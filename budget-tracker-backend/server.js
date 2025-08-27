const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');

// 加载环境变量
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// 中间件
app.use(cors());
app.use(express.json());

// 连接MongoDB数据库
mongoose.connect(process.env.MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
.then(() => console.log('MongoDB连接成功'))
.catch(err => console.error('MongoDB连接失败:', err));

// 用户模型
const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});

// 财务数据模型
const BudgetDataSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    monthKey: { type: String, required: true }, // 格式: YYYY-MM
    income: { type: Number, default: 0 },
    disposable: { type: Number, default: 0 },
    budgetItems: [{
        id: String,
        name: String,
        amount: Number,
        used: Number
    }],
    expenses: [{
        id: String,
        date: String,
        budgetId: String,
        amount: Number,
        note: String
    }],
    updatedAt: { type: Date, default: Date.now }
});

// 创建模型
const User = mongoose.model('User', UserSchema);
const BudgetData = mongoose.model('BudgetData', BudgetDataSchema);

// 生成JWT令牌
const generateToken = (userId) => {
    return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
        expiresIn: '30d'
    });
};

// 注册新用户
app.post('/api/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // 检查用户是否已存在
        let user = await User.findOne({ $or: [{ email }, { username }] });
        if (user) {
            return res.status(400).json({ message: '用户已存在' });
        }

        // 创建新用户
        user = new User({
            username,
            email,
            password
        });

        // 加密密码
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(password, salt);

        // 保存用户
        await user.save();

        // 返回令牌
        res.json({
            token: generateToken(user._id),
            user: {
                id: user._id,
                username: user.username,
                email: user.email
            }
        });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('服务器错误');
    }
});

// 用户登录
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // 检查用户是否存在
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ message: '无效的凭据' });
        }

        // 验证密码
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: '无效的凭据' });
        }

        // 返回令牌和用户信息
        res.json({
            token: generateToken(user._id),
            user: {
                id: user._id,
                username: user.username,
                email: user.email
            }
        });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('服务器错误');
    }
});

// 获取用户信息（需要认证）
app.get('/api/user', authenticateToken, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('-password');
        res.json(user);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('服务器错误');
    }
});

// 获取指定月份的预算数据
app.get('/api/budget/:monthKey', authenticateToken, async (req, res) => {
    try {
        const { monthKey } = req.params;
        const userId = req.user.id;

        let budgetData = await BudgetData.findOne({ userId, monthKey });

        // 如果没有数据，创建新的空数据
        if (!budgetData) {
            budgetData = new BudgetData({
                userId,
                monthKey,
                income: 0,
                disposable: 0,
                budgetItems: [],
                expenses: []
            });
            await budgetData.save();
        }

        res.json(budgetData);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('服务器错误');
    }
});

// 保存预算数据
app.post('/api/budget/:monthKey', authenticateToken, async (req, res) => {
    try {
        const { monthKey } = req.params;
        const userId = req.user.id;
        const { income, disposable, budgetItems, expenses } = req.body;

        let budgetData = await BudgetData.findOne({ userId, monthKey });

        if (budgetData) {
            // 更新现有数据
            budgetData.income = income;
            budgetData.disposable = disposable;
            budgetData.budgetItems = budgetItems;
            budgetData.expenses = expenses;
            budgetData.updatedAt = Date.now();
        } else {
            // 创建新数据
            budgetData = new BudgetData({
                userId,
                monthKey,
                income,
                disposable,
                budgetItems,
                expenses
            });
        }

        await budgetData.save();
        res.json(budgetData);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('服务器错误');
    }
});

// 认证中间件
function authenticateToken(req, res, next) {
    // 从请求头获取令牌
    const token = req.header('x-auth-token');

    // 检查令牌是否存在
    if (!token) {
        return res.status(401).json({ message: '无令牌，授权被拒绝' });
    }

    try {
        // 验证令牌
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = decoded;
        next();
    } catch (err) {
        res.status(401).json({ message: '令牌无效' });
    }
}

// 启动服务器
app.listen(PORT, () => console.log(`服务器运行在端口 ${PORT}`));
    