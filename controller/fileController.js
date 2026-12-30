const fileService = require("../service/file.service")
const User = require("../models/User")
const File = require("../models/File")
const ShareFiles = require("../models/ShareFiles")
const config = require("config")
const fs = require("fs")
const MongoClient = require("mongodb").MongoClient;
const sharp = require("sharp")
const uuid = require("uuid")
const utils = require("../utils/utils")
const JSZip = require("jszip");
const admzip = require('adm-zip')


class FileController {
    async createDir(req, res) {
        try {
            const {name, type, parent} = req.body
            const file = new File({name, type, parent, user: req.user.id})
            const parentFile = await File.findOne({_id: parent})
            if (!parentFile) {
                file.path = name;
                await fileService.createDir(file)
            } else {
                file.path = `${parentFile.path}\\${file.name}`
                await fileService.createDir(file)
                parentFile.childs.push(file._id)
                await parentFile.save()
            }
            await file.save()
            /* const mongoClient = new MongoClient("mongodb://localhost:27017/cloud-disk");

             const pushAncesstors = function (name, doc) {
                 if (doc.parent) {
                     db.collection.update({name: name}, {$addToSet: {"ancesstors": {name: doc.parent}}});
                     pushAncesstors(name, db.collection.findOne({name: doc.parent}))
                 }
             };

             db.collection.find().forEach(function (doc){
                 pushAncesstors(doc.name, doc);
             })*/
            return res.json(file)
        } catch (e) {
            console.log(e)
            return res.status(400).json({message: {fileCreateError: e}})
        }
    }

    async getPreview(req, res) {
        try {
            const file = await File.findOne({_id: req.query.id, user: req.query.userId})
            let path = config.get("filePath") + '\\' + req.query.userId + "\\" + file.path
            if (fs.existsSync(path)) {
                fs.readFile(path, function (err, data) {
                    try {
                        if (err) {
                            res.writeHead(500, {"Content-Type": "text/plain"});
                            res.write(err + "\n");
                            res.end();
                        } else {
                            sharp(data)
                                .resize(64, 64, {
                                    fit: sharp.fit.inside,
                                    withoutEnlargement: true
                                })
                                .toFormat('png')
                                .toBuffer()
                                .then(function (outputBuffer) {
                                    res.writeHead(200, {"Content-Type": "image/png"});
                                    res.write(outputBuffer, "binary");
                                    res.end();
                                });
                        }
                    } catch (e) {
                        return res.status(400).json({message: {fileFetchError: "Can not fetch files"}})
                    }
                });
            }
        } catch (e) {
            return res.status(400).json({message: {fileFetchError: "Can not fetch files"}})
        }
    }

    async fetchPublicFiles(req, res) {
        try {
            let {sort, sortDirection, search, parent} = req.query
            const publicId = req.query.linkId;
            const shareFilesObj = await ShareFiles.findById(publicId);

            async function getFilesPublic(publicId, sort, sortDirection, search, parent) {
                try {
                    let files = null
                    if (!search)
                        files = await File.find({accessLink: publicId, parent: parent}).sort({[sort]: sortDirection})
                    else
                        files = (await File.find({
                            accessLink: publicId,
                            parent: parent
                        }).sort({[sort]: sortDirection})).filter(file => file.name.toUpperCase().includes(search.toUpperCase()))


                    return (files)
                } catch (e) {
                    console.log(e)
                    return []
                }
            }

            if (shareFilesObj.dateExpired) {
                if (shareFilesObj.dateExpired > Date.now()) {
                    return res.json(await getFilesPublic(publicId, sort, sortDirection, search, parent))
                } else {
                    return res.status(403).json({linkExpired: "Link is expired."})
                }
            } else {
                return res.json(await getFilesPublic(publicId, sort, sortDirection, search, parent))
            }
        } catch (e) {
            console.log(e)
            return res.status(500).json({message: "Internal Server Error"})
        }
    }


    async createShareFiles(req, res) {
        try {
            const filesId = req.body.filesId;
            const name = req.body.name;
            let allFilesId = []
            const getFileChilds = async (fileParent, arr) => {
                let filesC = await File.find({parent: fileParent})
                for (let f1 of filesC) {
                    arr.push(f1)
                    arr = await getFileChilds(f1, arr)
                }
                return arr;
            }
            for (let fileId of filesId) {
                const file = await File.findById(fileId);
                if (file.type === 'dir') {
                    const arrF = (await getFileChilds(file, [])).reverse()
                    let filesIds = []
                    for (let file of arrF) {
                        filesIds.push(file._id)
                    }
                    allFilesId = allFilesId.concat(filesIds)
                    allFilesId.push(file._id)
                } else {
                    allFilesId.push(file._id)
                }
            }

            console.log(allFilesId)
            console.log(req.user.id)
            const dateExpired = req.body.dateExpired ? req.body.dateExpired : null
            let shareFiles = new ShareFiles({
                name: name,
                filesId: allFilesId,
                dateExpired: dateExpired,
                grant: [utils.GRANT_ACCESS.READ],
                user: (await User.findById(req.user.id))._id
            })
            await shareFiles.save()
            for (let fileId of allFilesId) {
                const file = await File.findById(fileId);
                file.accessLink.push(shareFiles.id)
                await file.save()

            }
            return res.json({idLink: shareFiles.id})
        } catch (e) {
            console.log(e)
            return res.status(500).json({message: "Internal Server Error"})
        }
    }

    async fetchFiles(req, res) {
        try {
            const {sort, sortDirection, search} = req.query
            let files = null
            if (!search)
                files = await File.find({user: req.user.id, parent: req.query.parent}).sort({[sort]: sortDirection})
            else
                files = (await File.find({
                    user: req.user.id,
                    parent: req.query.parent
                }).sort({[sort]: sortDirection})).filter(file => file.name.toUpperCase().includes(search.toUpperCase()))


            return res.json(files)
        } catch (e) {
            console.log(e)
            return res.status(400).json({message: {fileFetchError: "Can not fetch files"}})
        }
    }

    async uploadFile(req, res) {
        try {
            const file = req.files.file
            const fileName = decodeURI(req.body.fileName)

            const parent = await File.findOne({user: req.user.id, _id: req.body.parent})
            const user = await User.findOne({_id: req.user.id})
            if (user.usedSpace + file.size > user.diskSpace) {
                return res.status(400).json({message: {fileCreateError: "На диске нет свободного места для загрузки данного файла"}})
            }
            user.usedSpace = user.usedSpace + file.size

            let path;
            if (parent) {
                path = `${config.get("filePath")}\\${user._id}\\${parent.path}\\${decodeURI(fileName)}`
            } else {
                path = `${config.get("filePath")}\\${user._id}\\${decodeURI(fileName)}`
            }
            if (fs.existsSync(path)) {
                return res.status(400).json({message: {fileCreateError: "Данный файл существует"}})
            }
            file.mv(path)
            const type = fileName.split(".").pop()
            let filePath = fileName
            if (parent) {
                filePath = parent.path + "\\" + fileName
            }
            const dbFile = new File({
                name: fileName,
                type,
                size: file.size,
                path: filePath,
                parent: parent ? parent._id : undefined,
                user: user._id

            })

            await dbFile.save()
            await user.save()

            res.json(dbFile)
        } catch (e) {
            console.log(e)
            return res.status(500).json({message: {fileCreateError: e}})
        }
    }

    async downloadZipFile(req, res){
        try {
            function buildInternalPath(path){
                let array = path.split("\\")
                let outputPath = "";
                if(array.length>0){
                    for (let i = 0; i < array.length-1; i++) {
                        outputPath += array[i]
                    }
                }
                return outputPath;
            }
            const {linkId} = req.query
            const shareFiles = await ShareFiles.findById(linkId);
            const zp = new admzip();
            for (let fileId of shareFiles.filesId) {
                let file = await File.findById(fileId)
                let path = config.get("filePath") + '\\' + shareFiles.user + "\\" + file.path
                if (fs.existsSync(path) && file.type!=="dir") {
                    zp.addLocalFile(
                        path,
                        buildInternalPath(file.path)
                    );
                }
            }
            const data = zp.toBuffer();
            res.set('Content-Type','application/octet-stream');
            res.set('Content-Disposition', 'attachment;filename*=UTF-8\'\''+encodeURI(shareFiles.name)+'.zip');
            res.set('Content-Length',data.length);
            res.send(data);
        }catch (e) {
            console.log(e)
            return res.status(500).json({message: {fileDownloadError: "Download error"}})
        }
    }

    async downloadFile(req, res) {
        try {
            const file = await File.findOne({_id: req.query.id, user: req.user.id})
            let path = config.get("filePath") + '\\' + req.user.id + "\\" + file.path
            if (fs.existsSync(path)) {
                return res.download(path, file.name)
            }
            return res.status(400).json({message: {fileDownloadError: "File not found"}})
        } catch (e) {
            console.log(e)
            return res.status(500).json({message: {fileDownloadError: "Download error"}})
        }
    }

    async deleteFile(req, res) {
        try {
            const file = await File.findOne({_id: req.query.id, user: req.user.id})

            const getFileChilds = async (fileParent, arr) => {
                let filesC = await File.find({parent: fileParent})
                for (let f1 of filesC) {
                    arr.push(f1)
                    arr = await getFileChilds(f1, arr)
                }
                return arr;
            }

            if (!file) {
                return res.status(400).json({message: {fileDeleteError: "File not found"}})
            }
            let arrDelF = (await getFileChilds(file, [])).reverse()
            arrDelF.push(file)
            for (let fileToDelete of arrDelF) {
                fileService.deleteFile(fileToDelete)
                await fileToDelete.remove()
            }
            return res.json({message: {fileDeleteSuccess: `Файл ${file.name} был удален успешно`}})


        } catch (e) {
            return res.status(400).json({message: {fileDeleteError: "File delete error"}})
        }
    }

}

module.exports = new FileController()
