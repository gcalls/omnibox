const {username, password} = require('../config/admin')


const authorization = (req, res, next) => {
    if (req.headers.authorization) {
        const base64code = req.headers.authorization.split(' ')[1];
        const [username1, password1] = Buffer.from(base64code, 'base64').toString().split(':');
        return (username1 === username && password1 === password) ?
            next() : res.status(403).json({ success: false, error: { message: 'Invalid authorization' } });
    }
    return res.status(403).send({ success: false, error: { message: 'No authorization' } });
};

module.exports.auth = authorization