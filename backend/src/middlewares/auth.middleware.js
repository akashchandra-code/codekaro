const jwt = require('jsonwebtoken');
const userModel = require('../modules/auth/user.model');

const authMiddleware = async (req,res,next)=>{
    try{
        const token = req.cookies.token || req.header('Authorization')?.replace('Bearer ', '');
        if(!token){
            return res.status(401).json({message:'Unauthorized'});
        }
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await userModel.findById(decoded.id);
        if(!user){
            return res.status(401).json({message:'Unauthorized'});
        }
        req.user = user;
        next();

    } catch (error) {
        console.error(error);
        res.status(401).json({message:'Unauthorized'});
    }
}

const roleMiddleware = (roles)=>{
    return (req,res,next)=>{
        if(!roles.includes(req.user.role)){
            return res.status(403).json({message:'Forbidden'});
        }
        next();
    };
};

module.exports = {
    authMiddleware,
    roleMiddleware,
}