import sql from "../configs/db.js"

export const getUserCreations = async (req, res) => {
  try {
    const userId = req.user?.id || (await req.auth())?.userId;
    console.log("✅ Authenticated User ID:", userId); 

    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    const creations = await sql`
      SELECT * FROM creations
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
    `;

    console.log("✅ Found Creations:", creations); 

    res.json({ success: true, creations });
  } catch (error) {
    console.error("❌ Error in getUserCreations:", error.message);
    res.json({ success: false, message: error.message });
  }
};


export const getPublishCreations = async (req, res) => {
    try {

        const creations = await sql `SELECT * FROM creations WHERE publish = true ORDER BY created_at DESC` ;
        
        res.json({ success : true, creations})

    } catch (error) {
        res.json({ success : false, message : error.message})
    }
}

export const toggleLikeCreation = async (req, res) => {
    try {

        const userID = req.user?.id;
        if (!userID) {
        return res.status(401).json({ success: false, message: "Unauthorized: User not found" });
        }

        const {id} = req.body 
        const [creation] = await sql`SELECT * FROM creations WHERE id = ${id}`

        if(!creation) {
            return res.json({ success: false, message: "Creation not found"})
        }

        const currentLikes = creation.likes;
        const userIdstr = userID.toString();
        let updatedLikes;
        let message;

        if(currentLikes.includes(userIdstr)){
            updatedLikes = currentLikes.filter((user) => user !== userIdstr);
            message = 'Creation Unliked'
        } else {
            updatedLikes = [...currentLikes, userIdstr]
            message = 'Creation Liked'
        }

        const formattedArray = `{${updatedLikes.join(',')}}`

        await sql`UPDATE creations SET LIKES = ${formattedArray}:: text[] WHERE id = ${id}`;

        res.json({ success : true, message})

    } catch (error) {
        res.json({ success : false, message : error.message})
    }
}