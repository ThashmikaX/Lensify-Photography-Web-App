const bcrypt = require("bcryptjs")
const { User } = require("../models")

const BCRYPT_ROUNDS = 12
const PUBLIC_FIELDS = 'username firstName lastName email profilePicture bio location specialty role'
// Fields a user may set themselves. Role and password are handled separately.
const EDITABLE_FIELDS = ['username', 'firstName', 'lastName', 'bio', 'location', 'specialty']

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]))
const isHash = (value) => typeof value === 'string' && /^\$2[aby]\$\d{2}\$/.test(value)

const saveUser = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password || password.length < 8) {
            return res.status(400).json({ message: 'Email and a password of at least 8 characters are required.' });
        }
        if (await User.exists({ email })) {
            return res.status(409).json({ message: 'An account with this email already exists.' });
        }
        const user = new User({
            ...pick(req.body, EDITABLE_FIELDS),
            email,
            password: await bcrypt.hash(password, BCRYPT_ROUNDS),
            profilePicture: req.file.path,
        });
        const result = await user.save();
        res.status(201).json(pick(result.toObject(), ['_id', ...PUBLIC_FIELDS.split(' ')]));
    } catch (error) {
        console.error('saveUser failed', error);
        res.status(500).json({ message: 'Could not create the account.' });
    }
}

const verifyUser = async (req, res) => {
    const { email, password } = req.body;
    const user = email && password ? await User.findOne({ email }) : null;

    let valid = false;
    if (user && isHash(user.password)) {
        valid = await bcrypt.compare(password, user.password);
    } else if (user && user.password === password) {
        // Account created before passwords were hashed: accept once, then store the hash.
        valid = true;
        user.password = await bcrypt.hash(password, BCRYPT_ROUNDS);
        await user.save();
    }

    // One message for both cases, so the form can't be used to find which emails have accounts.
    if (!valid) {
        return res.status(400).send('Invalid email or password.');
    }

    res.send({ message: 'Logged in successfully.', userId: user._id });
}

const getUserProfile = async (req, res) => {
    const respond = await User.findById(req.query.id, 'firstName lastName email profilePicture bio location specialty').exec();
    res.send({ respond, message: "data get done" });
}

const updateUserProfile = async (req, res) => {
    const userId = req.query.id;
    const updatedData = pick(req.body, EDITABLE_FIELDS);

    // If a new profile picture was uploaded
    if (req.file) {
        updatedData.profilePicture = req.file.path;
    }

    try {
        const updatedUser = await User.findByIdAndUpdate(
            userId, 
            updatedData, 
            { returnDocument: 'after', select: 'firstName lastName email profilePicture bio location specialty' }
        ).exec();
        
        if (!updatedUser) {
            return res.status(404).send({ message: "User not found" });
        }
        
        res.send({ respond: updatedUser, message: "Profile updated successfully" });
    } catch (error) {
        res.status(500).send({ message: "Error updating profile", error: error.message });
    }
}

module.exports = {
    saveUser, verifyUser, getUserProfile, updateUserProfile
}