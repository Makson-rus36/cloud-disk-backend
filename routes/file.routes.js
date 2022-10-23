const express = require("express")
const User = require("../models/User")
const File = require("../models/File")
const {check, validationResult} = require("express-validator")
const config = require("config")
const authMiddleware = require("../middleware/auth.middleware")
const fileController = require("../controller/fileController")

const router = new express.Router()

router.post('', authMiddleware, fileController.createDir)
router.post('/upload', authMiddleware, fileController.uploadFile)
router.get('', authMiddleware, fileController.fetchFiles)
router.get('/download', authMiddleware, fileController.downloadFile)
router.delete('/delete', authMiddleware, fileController.deleteFile)
router.get('/preview', fileController.getPreview)
router.post("/share-create",authMiddleware, fileController.createShareFiles)
router.get("/get-public", fileController.fetchPublicFiles)
router.get("/download-public", fileController.downloadZipFile)


module.exports=router
