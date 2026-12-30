const log4js = require("log4js");
exports.logger=function(name="default"){
    let logger = log4js.getLogger(name);
    return logger;
}