import OpenAI from "openai";
import sql from "../configs/db.js";
import { clerkClient } from "@clerk/express";
import axios from "axios";
import {v2 as cloudinary} from 'cloudinary'
import fs from 'fs'
import pdf from 'pdf-parse/lib/pdf-parse.js'

const AI = new OpenAI({
    apiKey: process.env.GEMINI_API_KEY,
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/"
});

export const generateArticle = async (req, res) => {
  try {
    const { userId } = req.auth();
    const { prompt, length, type } = req.body; // ✅ FIXED: removed () and added `type`
    const plan = req.plan;
    const free_usage = req.free_usage;

    if (plan !== 'premium' && free_usage >= 10) {
      return res.json({ success: false, message: "Limit reached. Upgrade to continue." });
    }

    const response = await AI.chat.completions.create({
      model: "gemini-2.0-flash",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.7,
      max_tokens: length,
    });

    const content = response.choices[0].message.content;

    await sql`
      INSERT INTO creations(user_Id, prompt, content, type) 
      VALUES (${userId}, ${prompt}, ${content}, 'article')
    `;

    if (plan !== 'premium') {
      await clerkClient.users.updateUserMetadata(userId, {
        privateMetadata: {
          free_usage: free_usage + 1,
        },
      });
    }

    res.json({ success: true, content });

  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const generateBlogTitle = async (req, res) => {
  try {
    const { userId } = req.auth();
    const { prompt, type } = req.body; 
    const plan = req.plan;
    const free_usage = req.free_usage;

    if (plan !== 'premium' && free_usage >= 10) {
      return res.json({ success: false, message: "Limit reached. Upgrade to continue." });
    }

    const response = await AI.chat.completions.create({
      model: "gemini-2.0-flash",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.7,
      max_tokens: 100,
    });

    const content = response.choices[0].message.content;

    await sql`
      INSERT INTO creations(user_Id, prompt, content, type) 
      VALUES (${userId}, ${prompt}, ${content}, 'blog-title')
    `;

    if (plan !== 'premium') {
      await clerkClient.users.updateUserMetadata(userId, {
        privateMetadata: {
          free_usage: free_usage + 1,
        },
      });
    }

    res.json({ success: true, content });

  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const generateImage = async (req, res) => {
  try {
    const { userId } = req.auth();
    const { prompt, publish } = req.body; 
    const plan = req.plan;

    // Only premium users can use it
    if (plan !== 'premium') {
      return res.json({ success: false, message: "This feature is only available for premium subscribed users!" });
    }

    const formData = new FormData()
    formData.append('prompt', prompt)
    const {data} = await axios.post("https://clipdrop-api.co/text-to-image/v1", formData, {
        headers: {'x-api-key': process.env.CLIPDROP_API_KEY },
        responseType: "arraybuffer",
    })

    const base64Img = `data:image/png;base64,${Buffer.from(data, 'binary').toString('base64')}`

    const {secure_url} = await cloudinary.uploader.upload(base64Img)

    await sql`
      INSERT INTO creations(user_Id, prompt, content, type, publish) 
      VALUES (${userId}, ${prompt}, ${secure_url}, 'image', ${publish ?? false} )
    `;

    

    res.json({ success: true, content : secure_url});

  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};


export const removeImageBackground = async (req, res) => {
  try {
    const { userId } = req.auth();
    const image = req.file; 
    const plan = req.plan;

    // Only premium users can use it
    if (plan !== 'premium') {
      return res.json({ success: false, message: "This feature is only available for premium subscribed users!" });
    }

    // main bg removal code using api 
    const {secure_url} = await cloudinary.uploader.upload(image.path, {
      transformation: [
        {
          effect : 'background_removal',
          background_removal: 'remove_the_background'
        }
      ]
    })

    // to store the image in database
    await sql`
      INSERT INTO creations(user_Id, prompt, content, type ) 
      VALUES (${userId}, 'Remove background from image', ${secure_url}, 'image' )
    `;

    res.json({ success: true, content : secure_url});

  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

export const removeImageObject = async (req, res) => {
  try {
    const { userId } = req.auth();
    const { object } = req.body;
    const image = req.file; 
    const plan = req.plan;

    // Only premium users can use it
    if (plan !== 'premium') {
      return res.json({ success: false, message: "This feature is only available for premium subscribed users!" });
    }

    // main obj removal code using api 
    const {public_id} = await cloudinary.uploader.upload(image.path)
    const imageUrl = cloudinary.url(public_id, {
      transformation: [{effect: `gen_remove:${object}`}],
      resource_type: 'image'

    })

    // to store the image in database
    await sql`
      INSERT INTO creations(user_Id, prompt, content, type ) 
      VALUES (${userId}, ${`Removed ${object} from image`}, ${imageUrl}, 'image' )
    `;

    res.json({ success: true, content : imageUrl});

  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};


export const reviewResume = async (req, res) => {
  try {
    const { userId } = req.auth(); 
    const resume = req.file; 
    const plan = req.plan;

    // Only premium users can use it
    if (plan !== 'premium') {
      return res.json({ success: false, message: "This feature is only available for premium subscribed users!" });
    }

    // main obj removal code using api 
    if(resume.size > 5 * 1024 * 1024) // 5 * 1024 * 1024 this means its greater than 5MB
    {
      return res.jason({success : false, message : "Resume file size exceeds allowed file size (5MB) "})
    }
    const dataBuffer = fs.readFileSync(resume.path)
    const pdfData = await pdf(dataBuffer)
    
    const prompt  = `Review the following resume and provide constructive feedback on its strengths, weakness and area for imporvements. Resume content: 
    \n\n${pdfData.text}`

    const response = await AI.chat.completions.create({
      model: "gemini-2.0-flash",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.7,
      max_tokens: 1000,
    });

    const content = response.choices[0].message.content;

    // to store the image in database
    await sql`
      INSERT INTO creations(user_Id, prompt, content, type ) 
      VALUES (${userId}, 'Review the uploaded resume', ${content}, 'resume-review' )
    `;

    res.json({ success: true, content});

  } catch (error) {
    console.log(error.message);
    res.json({ success: false, message: error.message });
  }
};

