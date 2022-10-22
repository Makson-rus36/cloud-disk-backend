const express = require("express");
const mongoose = require("mongoose")
const config = require("config")
const fileUpload = require("express-fileupload")

const authRouter = require("./routes/auth.routes")
const fileRouter = require("./routes/file.routes")
const staticRouter = require("./routes/static.routes")
const cors = require("./middleware/cors.middleware");

const app = express()
const PORT = config.get("serverPort")
const URL_DB = config.get("dbUrl")

app.use(fileUpload({}))
app.use(cors)
app.use(express.json())
app.use("/static", staticRouter)
app.use("/api/auth", authRouter)
app.use("/api/files", fileRouter)

const start = async () => {
    try {
        mongoose.connect(URL_DB, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
            family: 4
        })
            .then(db => console.log('DB is connected'))
            .catch(err => console.log(err));

        app.listen(PORT, () => {
            console.log("Server starting on port: ", PORT)
        })
    } catch (e) {
        console.log(e)
    }
}

start()
