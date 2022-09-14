const fileService = require("../service/file.service")
const User = require("../models/User")
const File = require("../models/File")
const config = require("config")
const fs = require("fs")
const MongoClient = require("mongodb").MongoClient;
const sharp = require("sharp")
const uuid = require("uuid")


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

            const parent = await File.findOne({user: req.user.id, _id: req.body.parent})
            const user = await User.findOne({_id: req.user.id})
            if (user.usedSpace + file.size > user.diskSpace) {
                return res.status(400).json({message: {fileCreateError: "На диске нет свободного места для загрузки данного файла"}})
            }
            user.usedSpace = user.usedSpace + file.size

            let path;
            if (parent) {
                path = `${config.get("filePath")}\\${user._id}\\${parent.path}\\${file.name}`
            } else {
                path = `${config.get("filePath")}\\${user._id}\\${file.name}`
            }
            if (fs.existsSync(path)) {
                return res.status(400).json({message: {fileCreateError: "Данный файл существует"}})
            }
            file.mv(path)
            const type = file.name.split(".").pop()
            let filePath = file.name
            if (parent) {
                filePath = parent.path + "\\" + file.name
            }
            const dbFile = new File({
                name: file.name,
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

    async uploadAvatar(res, req){
        try{
            const file = req.files.file
            if(file.name.split(".").pop()!=='jpg')
                return res.status(400).json({message: {avatarUploadError: "Avatar must be file with extension .jpg"}})
            const user = await User.findById(req.user.id)
            const avatarName = uuid.v4()+".jpg"
            await file.mv(config.get("staticPath") + "\\" + avatarName)
            user.avatar = avatarName
            user.save()
            return res.json(user)

        }catch (e){
            return res.status(400).json({message: {avatarUploadError: "Avatar upload error"}})
        }
    }
    async deleteAvatar(res, req){
        try{
            const user = await User.findById(req.user.id)
            fs.unlinkSync(config.get("staticPath") + "\\" + user.avatar)
            user.avatar = null
            user.save()

            return res.json(user)

        }catch (e){
            return res.status(400).json({message: {avatarUploadError: "Avatar delete error"}})
        }
    }
}

module.exports = new FileController()
