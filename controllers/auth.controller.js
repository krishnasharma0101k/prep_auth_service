import { app } from "../configs/firebase.js"
import { getAuth } from "firebase-admin/auth"
import  User  from "../models/user.model.js"
import crypto from 'crypto'
import redis from "../configs/redis.js"


export const GoogleAuth = async (req, res) => {
    try {
        const { token } = req.body
        const decoded = await getAuth(app).verifyIdToken(token)

        let user = await User.findOne({ firebaseUid: decoded.uid })

        if (!user) {
            user = await User.create({
                firebaseUid: decoded.uid,
                name: decoded.name,
                email: decoded.email
            })
        }

        const sessionId = crypto.randomUUID()

        await redis.set(`session:${sessionId}`, JSON.stringify({
            userId: user._id,
            name: user.name,
            email: user.email,
            interviewCoin: user.interviewCoin
        }), "EX", 7 * 24 * 60 * 60)

        res.cookie("session", sessionId, {
          httpOnly: true,
          secure: true,
          sameSite: "none",
          maxAge: 7 * 24 * 60 * 60 * 1000,
        })

        return res.status(200).json({ success: true, user })

    } catch (error) {
    console.error("Google auth error:", error)
    return res.status(500).json({ success: false, message: error.message })
}
}


export const logOut = async (req,res) => {
    try {
        const sessionId = req.cookies?.session

        if (sessionId) {
            await redis.del(`session:${sessionId}`)
        }

        res.clearCookie("session", {
             httpOnly: true,
            secure: false,
            sameSite: "strict",
        })

        return res.status(200).json({success: true, message: "LogOut Successfuly"})

    } catch (error) {
         return res.status(500).json({success: false, message: error.message})
    }
}

export const useCoins = async (req, res) => {
  try {
    const sessionId = req.cookies?.session;

    if (!sessionId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const session = await redis.get(`session:${sessionId}`);

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Session expired",
      });
    }

    const sessionData = JSON.parse(session);

    const { coins, action } = req.body;

    if (!coins) {
      return res.status(400).json({
        success: false,
        message: "Coins are required",
      });
    }

    const user = await User.findById(sessionData.userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.interviewCoin < coins) {
      return res.status(403).json({
        success: false,
        message: "Not enough interview coins",
        interviewCoin: user.interviewCoin,
      });
    }

    user.interviewCoin -= coins;

    await user.save();

    await redis.set(
      `session:${sessionId}`,
      JSON.stringify({
        userId: user._id,
        name: user.name,
        email: user.email,
        interviewCoin: user.interviewCoin,
      }),
      "EX",
      7 * 24 * 60 * 60
    );

    return res.status(200).json({
      success: true,
      message: "Interview coins updated successfully",
      action,
      interviewCoin: user.interviewCoin,
    });
  } catch (error) {
    console.error("useCoins error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const addCoins = async (req, res) => {
  try {
    const sessionId = req.cookies?.session;

    if (!sessionId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const session = await redis.get(`session:${sessionId}`);

    if (!session) {
      return res.status(401).json({
        success: false,
        message: "Session expired",
      });
    }

    const sessionData = JSON.parse(session);
    const {coins} = req.body

    if (!coins || coins <= 0) {
      return res.status(400).json({
        success: false,
        message: "Vaild coins are required"
      })
    }

    const user = await User.findById(sessionData.userId)

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "User not found"
      })
    }

    user.interviewCoin += Number(coins)

    await user.save()

    await redis.set(
      `session:${sessionId}`,
      JSON.stringify({
        userId: user._id,
        name: user.name,
        email: user.email,
        interviewCoin: user.interviewCoin,
      }),
      "EX",
      7 * 24 * 60 * 60
    );

    return res.status(200).json({
      success: true,
      message: "Coins added seccussfully",
      interviewCoin: user.interviewCoin
    })

  } catch (error) {
    console.error("addcoins error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

export const addCoinsInternal = async (req, res) => {
  try {
    if (req.headers["x-internal-key"] !== process.env.INTERNAL_API_KEY) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const { userId, coins } = req.body;

    if (!userId || !Number.isFinite(Number(coins)) || Number(coins) <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid userId and coins are required",
      });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $inc: { interviewCoin: Number(coins) } },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json({
      success: true,
      message: "Coins added successfully",
      interviewCoin: user.interviewCoin,
    });
  } catch (error) {
    console.error("addCoinsInternal error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};