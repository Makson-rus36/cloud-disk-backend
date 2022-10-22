const {Schema, ObjectId, model} = require("mongoose");



const ShareFiles = new Schema({
    dateCreated:{type: Date, default: Date.now()},
    filesId:[{type: ObjectId, ref:"File"}],
    dateExpired:{type: Date, required: false},
    grant:[{type: String}],
    user:{type: ObjectId, ref:"User", required: true}
})


module.exports = model("ShareFiles", ShareFiles)
