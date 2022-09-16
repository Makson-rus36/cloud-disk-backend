const config = require("config");
const fs = require("fs");
const sharp = require("sharp");
const User = require("../models/User");
const uuid = require("uuid");

class StaticController {
    async getStaticImages(req, res) {
        try {
            let width = 64
            let height = 64
            let quality = 90
            if (req.query.width) {
                width = Number.parseInt(req.query.width)
            }
            if (req.query.height) {
                height = Number.parseInt(req.query.height)
            }
            if (req.query.quality) {
                quality = Number.parseInt(req.query.quality)
            }

            let path = config.get("staticPath") + '\\' + req.params.id
            if (fs.existsSync(path)) {
                fs.readFile(path, function (err, data) {
                    try {
                        if (err) {
                            res.writeHead(500, {"Content-Type": "text/plain"});
                            res.write(err + "\n");
                            res.end();
                        } else {
                            sharp(data)
                                .resize(width, height, {
                                    fit: sharp.fit.inside,
                                    withoutEnlargement: true
                                })
                                .jpeg({
                                    quality: quality,
                                })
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

    async uploadAvatar(req, res) {
        try {
            const file = req.files.file
            if (['jpg', 'jpeg'].includes(file.name.split(".").pop()) === false)
                return res.status(400).json({message: {avatarUploadError: "Avatar must be file with extension: .jpg, .jpeg"}})
            const user = await User.findById(req.user.id)
            if (fs.existsSync(config.get("staticPath") + "\\" + user.avatar))
                await fs.unlinkSync(config.get("staticPath") + "\\" + user.avatar)
            const avatarName = uuid.v4() + "." + file.name.split(".").pop()
            user.avatar = avatarName
            await file.mv(config.get("staticPath") + "\\" + user.avatar + "_temp")
            fs.readFile(config.get("staticPath") + "\\" + user.avatar + "_temp", function (err, data) {
                try {
                    if (err) {
                        return res.status(400).json({message: {avatarUploadError: "Avatar upload error"}})
                    } else {
                        sharp(data).resize(1000, 1000, {
                            fit: sharp.fit.inside,
                            withoutEnlargement: true
                        })
                            .jpeg({quality: 90})
                            .toFile(config.get("staticPath") + "\\" + avatarName)
                            .then(() => {
                                fs.unlinkSync(config.get("staticPath") + "\\" + user.avatar + "_temp")
                                user.save()
                                return res.json({user: user})
                            })

                    }
                } catch (e) {
                    return res.status(400).json({message: {avatarUploadError: "Avatar upload error"}})
                }
            });

        } catch (e) {
            console.log(e)
            return res.status(400).json({message: {avatarUploadError: "Avatar upload error"}})
        }
    }

    async deleteAvatar(req, res) {
        try {
            const user = await User.findById(req.user.id)
            fs.unlinkSync(config.get("staticPath") + "\\" + user.avatar)
            user.avatar = null
            user.save()
            return res.json(user)

        } catch (e) {
            return res.status(400).json({message: {avatarUploadError: "Avatar delete error"}})
        }
    }
}

module.exports = new StaticController()
