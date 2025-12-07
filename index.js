require('dotenv').config()
const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const app = express();
const admin = require("firebase-admin");
const jwt = require('jsonwebtoken');
const port = process.env.PORT || 3000;

//MIDDLEWARE
app.use(cors())
app.use(express.json());

const decodedKey = Buffer.from(process.env.FB_SERVICE_KEY, 'base64').toString('utf8');
const serviceAccount = JSON.parse(decodedKey);

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.4rwbtd5.mongodb.net/?appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
 
});


  

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)

     const db = client.db('noticeboard'); // database name
      const usersCollection = db.collection('users');
      const noticeCollection = db.collection('notice');

        
      //token middleware
        const verifyFirebaseToken = (req, res, next) => {
            const authHeader = req.headers.authorization;

            if (!authHeader || !authHeader.startsWith("Bearer ")) {
                return res.status(401).json({ message: "Unauthorized" });
            }

            const token = authHeader.split(" ")[1];

            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                req.decoded = decoded; // attach decoded user info
                next();
            } catch (error) {
                return res.status(403).json({ message: "Invalid/Expired token" });
            }
        };

 const verifyAdmin = async (req, res, next) => {
            const email = req.decoded.email;
            const query = { email }
            const user = await usersCollection.findOne(query);
            if (!user || user.role !== 'admin') {
                return res.status(403).send({ message: 'forbidden access' })
            }
            next();
        }

 const verifyVendor = async (req, res, next) => {
            const email = req.decoded.email;
            const query = { email }
            const user = await usersCollection.findOne(query);
            if (!user || user.role !== 'teacher') {
                return res.status(403).send({ message: 'forbidden access' })
            }
            next();
        }
//jwt token
        app.post("/jwt", async (req, res) => {
            const { email } = req.body;
            const user = { email }
            const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "1d" });
            console.log(token)
            res.send({ token });
        });


        
       // users apis
        app.get("/users/search", async (req, res) => {
            const emailQuery = req.query.email || "";
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 10;

            const regex = new RegExp(emailQuery, "i");

            try {
                const total = await usersCollection.countDocuments({ email: { $regex: regex } });

                const users = await usersCollection
                    .find({ email: { $regex: regex } })
                    .skip((page - 1) * limit)
                    .limit(limit)
                    .toArray();

                res.send({
                    users,
                    totalPages: Math.ceil(total / limit),
                    currentPage: page,
                    total,
                });
            } catch (error) {
                console.error("Error searching users", error);
                res.status(500).send({ message: "Error searching users" });
            }
        });


        // GET: Get user role by email
        app.get('/users/:email/role', async (req, res) => {
            try {
                const email = req.params.email;

                if (!email) {
                    return res.status(400).send({ message: 'Email is required' });
                }

                const user = await usersCollection.findOne({ email });
                console.log("User found:", user);

                if (!user) {
                    return res.status(404).send({ message: 'User not found' });
                }

                res.send({ role: user.role || 'user' });
            } catch (error) {
                console.error('Error getting user role:', error);
                res.status(500).send({ message: 'Failed to get role' });
            }
        });
    app.post('/users', async (req, res) => {
            const email = req.body.email;
            const userExists = await usersCollection.findOne({ email })
            if (userExists) {
                // update last log in
                return res.status(200).send({ message: 'User already exists', inserted: false });
            }
            const user = req.body;
            const result = await usersCollection.insertOne(user);
            res.send(result);
        })

        app.patch("/users/:id/role", verifyFirebaseToken, verifyAdmin, async (req, res) => {
            const { id } = req.params;
            const { role } = req.body;

            if (!["admin", "user", "teacher"].includes(role)) {
                return res.status(400).send({ success: false, message: "Invalid role" });
            }

            try {
                const targetUser = await usersCollection.findOne({ _id: new ObjectId(id) });
                if (!targetUser) {
                    return res.status(404).send({ success: false, message: "User not found" });
                }

                // Prevent changing default admin
                if (targetUser.email === process.env.DEFAULT_ADMIN_EMAIL) {
                    return res.status(403).send({ success: false, message: "Cannot modify default admin" });
                }

                const result = await usersCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { role } }
                );

                if (result.modifiedCount > 0) {
                    return res.send({ success: true, message: `User role updated to ${role}` });
                } else {
                    return res.status(400).send({ success: false, message: "No changes made (same role?)" });
                }
            } catch (error) {
                console.error("Error updating user role", error);
                return res.status(500).send({ success: false, message: "Failed to update user role",  details: error.message });
            }
        });


// Vendor: Create notice
app.post("/api/notices", verifyFirebaseToken, verifyVendor, async (req, res) => {
  try {
    const notice = req.body;
    notice.createdAt = new Date();
    notice.approved = false; // default pending
    const result = await noticeCollection.insertOne(notice);
    res.status(201).send({ success: true, insertedId: result.insertedId });
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Failed to add notice" });
  }
});


// Admin: Approve notice
app.patch("/api/notices/:id/approve", verifyFirebaseToken, verifyAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const result = await noticeCollection.updateOne(
      { _id: new ObjectId(id) },
      { $set: { approved: true, approvedAt: new Date() } }
    );
    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Failed to approve notice" });
  }
});


// Admin: Edit notice
app.put("/api/notices/:id", verifyFirebaseToken, verifyAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const updateDoc = { $set: req.body };
    const result = await noticeCollection.updateOne({ _id: new ObjectId(id) }, updateDoc);
    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Failed to update notice" });
  }
});


// Admin: Delete notice
app.delete("/api/notices/:id", verifyFirebaseToken, verifyAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const result = await noticeCollection.deleteOne({ _id: new ObjectId(id) });
    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ message: "Failed to delete notice" });
  }
});

// Admin: Dashboard stats
app.get("/api/admin/dashboard-stats", verifyFirebaseToken, verifyAdmin, async (req, res) => {
  try {
    const totalUsers = await usersCollection.countDocuments();
    const totalNotices = await noticeCollection.countDocuments();
    const approvedNotices = await noticeCollection.countDocuments({ approved: true });
    const pendingNotices = await noticeCollection.countDocuments({ approved: false });

    res.send({
      totalUsers,
      totalNotices,
      approvedNotices,
      pendingNotices,
    });
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Failed to fetch dashboard stats" });
  }
});


// Vendor & Admin: Fetch notices with filter
app.get("/api/notices", verifyFirebaseToken, async (req, res) => {
  try {
    const { department, type } = req.query;
    const email = req.decoded.email;
    const user = await usersCollection.findOne({ email });

    const filter = {};
    if (department) filter.department = department;
    if (type) filter.type = type;

    // Vendors can see their own + approved
    if (user.role === "vendor") {
      filter.$or = [{ approved: true }, { publisherEmail: email }];
    }
    // Admins can see all, no filter needed

    const notices = await noticeCollection
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    res.send(notices);
  } catch (error) {
    console.error(error);
    res.status(500).send({ error: "Failed to fetch notices" });
  }
});

// PUBLIC: Fetch only approved notices
app.get("/api/public-notices", async (req, res) => {
  try {
    const { department, type } = req.query;
    const filter = { approved: true }; // only approved ones

    if (department) filter.department = department;
    if (type) filter.type = type;

    const notices = await noticeCollection
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    res.send(notices);
  } catch (error) {
    console.error(error);
    res.status(500).send({ error: "Failed to fetch public notices" });
  }
});
// GET: Get single notice by ID (login required)
app.get("/api/notices/:id", verifyFirebaseToken, async (req, res) => {
  try {
    const { id } = req.params;
    const notice = await noticeCollection.findOne({ _id: new ObjectId(id) });

    if (!notice) {
      return res.status(404).send({ message: "Notice not found" });
    }

    // Only allow viewing if notice is approved or the user is the publisher/admin
    const email = req.decoded.email;
    const user = await usersCollection.findOne({ email });

    if (!notice.approved && user.role !== "admin" && notice.publisherEmail !== email) {
      return res.status(403).send({ message: "You cannot view this notice" });
    }

    res.send(notice);
  } catch (error) {
    console.error(error);
    res.status(500).send({ message: "Failed to fetch notice details" });
  }
});






    await client.connect();
    // Send a ping to confirm a successful connection
    // await client.db("admin").command({ ping: 1 });
    
    

    
    
    
    
    
    
    
    console.log("Pinged your deployment. You successfully connected to MongoDB!");



  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('notice board server running')
})
app.listen(port, () => {
  console.log(`notice board is running on port ${port}`);
})





