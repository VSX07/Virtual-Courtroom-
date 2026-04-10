const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    // Assuming req.user is populated via auth middleware (JWT)
    // For this demonstration, we'll assume req.user has a 'role'
    if (!req.user || !req.user.role) {
       return res.status(401).json({ error: "Access denied. Authentication required or role missing." });
    }
    
    if (!allowedRoles.includes(req.user.role)) {
       return res.status(403).json({ error: "Forbidden. You do not have the required role to access this route." });
    }
    
    next();
  };
};

module.exports = { authorizeRoles };
