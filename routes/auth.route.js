import express from "express"
import { addCoinsInternal, GoogleAuth, logOut, useCoins } from "../controllers/auth.controller.js"

const authRouter = express.Router()

authRouter.post("/login", GoogleAuth)
authRouter.post("/logout", logOut)
authRouter.post("/user-coins", useCoins)
authRouter.post("/internal/add-coins", addCoinsInternal)

export default authRouter