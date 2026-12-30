function errorHandler(err, _req, res, _next) {
  console.error("Error:", err);

  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ success: false, message: messages.join(", ") });
  }

  if (err.code === 11000) {
    return res.status(409).json({ success: false, message: "Duplicate entry — resource already exists" });
  }

  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({ success: false, message: "Invalid token" });
  }

  const response = {
    success: false,
    message: err.message || "Internal server error",
  };
  if (err.infrastructure) {
    response.code = err.code || "INFRASTRUCTURE_UNAVAILABLE";
    response.infrastructure = true;
  }

  res.status(err.statusCode || 500).json(response);
}

module.exports = errorHandler;