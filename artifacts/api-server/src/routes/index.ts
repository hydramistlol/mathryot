import accounts from "./accounts";
import { Router, type IRouter } from "express";
import healthRouter from "./health";

/**
 * Собирает маршруты API в одном роутере.
 * Принимает подроутеры приложения и экспортирует общий набор для префикса /api.
 */
const router: IRouter = Router();

router.use(healthRouter);
router.use("/account", accounts);

export default router;
