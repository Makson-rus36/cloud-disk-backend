const express = require("express")
const User = require("../models/User")
const bcrypt = require("bcryptjs")
const jwt = require("jsonwebtoken")
const {check, validationResult} = require("express-validator")
const config = require("config")
const authMiddleware = require("../middleware/auth.middleware")
const fileService = require("../service/file.service")
const File = require("../models/File")

const router = new express.Router()


router.post("/registration",
    [
        check('email', 'Uncorrect email').isEmail(),
        check('password', 'Password must be longer than 3 and shorter than 12').isLength({min: 3, max: 12})
    ],
    async (req, res, next) => {
        try {
            const errors = validationResult(req)
            if (!errors.isEmpty()) {
                return res.status(400).json({
                    message: "Uncorrect request",
                    errors
                });
            }
            const {email, password} = req.body;
            const candidate = await User.findOne({email: email})
            if (candidate) {
                return res.status(400)
                    .json({message: {email:`User with email ${email} is exist`}});

            }
            const hashPassword = await bcrypt.hash(password, 5)
            const user = new User({email, password: hashPassword})
            await user.save()
            await fileService.createDir(new File({user: user._id, name:''}))
            return res.json({
                message: "User was created"
            })
        } catch (e) {
            console.log(e)
            return res.send({message: "Server error"});
        }
    })

router.post("/login",
    async (req, res, next) => {
        try {
            const {email, password} = req.body
            const  user = await User.findOne({email})
            if(!user){
                return res.status(404).send({message:{email: "User not found"}})
            }
            const isPassValid = bcrypt.compareSync(password, user.password)
            if(!isPassValid){
                return res.status(400).send({message:{password: "Invalid password"}})
            }
            const token = jwt.sign({id: user.id}, config.get("secretKey"), {expiresIn: "3h"});
            return res.json({
                token,
                user:{
                    id:user.id,
                    email: user.email,
                    diskSpace: user.diskSpace,
                    usedSpace: user.usedSpace,
                    avatar: user.avatar
                }
            })
        } catch (e) {
            console.log(e)
            return res.send({message: "Server error"});
        }
    })

router.get("/check_auth",authMiddleware,
    async (req, res, next) => {
        try {
            const user = await User.findOne({_id: req.user.id})
            const token = jwt.sign({id: user.id}, config.get("secretKey"), {expiresIn: "3h"});
            return res.json({
                token,
                user:{
                    id:user.id,
                    email: user.email,
                    diskSpace: user.diskSpace,
                    usedSpace: user.usedSpace,
                    avatar: user.avatar
                }
            })
        } catch (e) {
            console.log(e)
            return res.status(500).json({message: "Server error"});
        }
    })


module.exports = router

