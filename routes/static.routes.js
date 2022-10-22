const express = require("express")
const staticController = require("../controller/staticController")
const authMiddleware = require("../middleware/auth.middleware");

const router = new express.Router()
router.get('/:id', staticController.getStaticImages)
router.post('/avatar', authMiddleware, staticController.uploadAvatar)
router.delete('/avatar', authMiddleware, staticController.deleteAvatar)

module.exports=router
