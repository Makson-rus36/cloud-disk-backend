const jwt = require("jsonwebtoken")
const config = require("config")


module.exports = (req, res, next)=>{
    if(req.method==='OPTIONS'){
        return next()
    }
    try{
        const token = req.headers.authorization.split(' ')[1]
        if(!token){
            return res.status(401).json({message:{errorAuth: 'Auth error'}})
        }
        const decode = jwt.decode(token, config.get("secretKey"))
        req.user = decode
        next()
    }catch (e){
        console.log(e)
        return res.status(500).json({message:{errorAuth: 'Server error'}})
    }
}
