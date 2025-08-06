// Middleware to check user id and has premium plan

import { clerkClient } from "@clerk/express";
import { response } from "express";

export const auth = async (req, res, next)=> {
    try {
        const {userId, has} = await req.auth();
        const hasPremiumPlan = await has({plan: 'premium'});

        const user = await clerkClient.users.getUser(userId);

        //
        if (!user) {
        return res.status(401).json({ success: false, message: "Unauthorized: User not found" });
        }

        // ✅ Fix: Attach user info to request
        req.user = { id: userId, email: user.emailAddresses[0]?.emailAddress || "" };
        //

        if(!hasPremiumPlan && user.privateMetadata.free_usage){
            req.free_usage = user.privateMetadata.free_usage;
        } else {
            await clerkClient.users.updateUserMetadata(userId, {
                privateMetadata: {
                    free_usage: 0
                }
            }) 
            req.free_usage = 0;
        }
        req.plan = hasPremiumPlan ? 'premium' : 'free';
        next()
    } catch (error) {
        response.json({success: false, message: error.message})
    }
}