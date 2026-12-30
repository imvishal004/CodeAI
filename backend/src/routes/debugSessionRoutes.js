const router = require("express").Router();
const auth = require("../middleware/auth");
const { apiLimiter, aiDebugLimiter } = require("../middleware/rateLimiter");
const ctrl = require("../controllers/debugSessionController");

router.use(auth);
router.get("/tools", apiLimiter, ctrl.getTools);
router.get("/", apiLimiter, ctrl.getHistory);
router.get("/:id", apiLimiter, ctrl.getById);
router.post("/:id/tools", apiLimiter, ctrl.runTool);
router.post("/:id/agent", aiDebugLimiter, ctrl.runAgent);

module.exports = router;