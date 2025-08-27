// 配置Tailwind自定义颜色
tailwind.config = {
    theme: {
        extend: {
            colors: {
                primary: '#3b82f6',
                secondary: '#10b981',
                accent: '#f59e0b',
                danger: '#ef4444',
                dark: '#1e293b',
                light: '#f8fafc'
            },
            fontFamily: {
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
        }
    }
};

// API基础URL - 根据实际部署情况修改
const API_URL = 'http://localhost:5000/api';

// 认证服务
const authService = {
    // 检查用户是否已登录
    isLoggedIn() {
        return localStorage.getItem('token') !== null;
    },
    
    // 获取当前用户令牌
    getToken() {
        return localStorage.getItem('token');
    },
    
    // 注册新用户
    async register(username, email, password) {
        try {
            const response = await fetch(`${API_URL}/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, email, password })
            });
            
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.message || '注册失败');
            }
            
            // 保存令牌和用户信息
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            
            return data.user;
        } catch (err) {
            console.error('注册错误:', err);
            throw err;
        }
    },
    
    // 用户登录
    async login(email, password) {
        try {
            const response = await fetch(`${API_URL}/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email, password })
            });
            
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.message || '登录失败');
            }
            
            // 保存令牌和用户信息
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            
            return data.user;
        } catch (err) {
            console.error('登录错误:', err);
            throw err;
        }
    },
    
    // 用户登出
    logout() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
    },
    
    // 获取当前用户信息
    async getCurrentUser() {
        try {
            const token = this.getToken();
            if (!token) return null;
            
            const response = await fetch(`${API_URL}/user`, {
                headers: {
                    'x-auth-token': token
                }
            });
            
            if (!response.ok) {
                // 令牌无效或过期
                this.logout();
                return null;
            }
            
            const user = await response.json();
            return user;
        } catch (err) {
            console.error('获取用户信息错误:', err);
            this.logout();
            return null;
        }
    }
};

// 数据服务 - 与后端API交互
const dataService = {
    // 获取指定月份的预算数据
    async getBudgetData(monthKey) {
        try {
            const token = authService.getToken();
            if (!token) throw new Error('未登录');
            
            const response = await fetch(`${API_URL}/budget/${monthKey}`, {
                headers: {
                    'x-auth-token': token
                }
            });
            
            if (!response.ok) {
                throw new Error('获取预算数据失败');
            }
            
            return await response.json();
        } catch (err) {
            console.error('获取预算数据错误:', err);
            throw err;
        }
    },
    
    // 保存预算数据
    async saveBudgetData(monthKey, data) {
        try {
            const token = authService.getToken();
            if (!token) throw new Error('未登录');
            
            const response = await fetch(`${API_URL}/budget/${monthKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-auth-token': token
                },
                body: JSON.stringify(data)
            });
            
            if (!response.ok) {
                throw new Error('保存预算数据失败');
            }
            
            return await response.json();
        } catch (err) {
            console.error('保存预算数据错误:', err);
            throw err;
        }
    }
};

// 数据模型 - 负责数据管理和业务逻辑
const appData = {
    currentMonth: new Date(),
    months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
    data: null, // 当前月份的数据，从服务器获取
    
    // 初始化数据
    async init() {
        const currentKey = this.getCurrentMonthKey();
        try {
            this.data = await dataService.getBudgetData(currentKey);
        } catch (err) {
            console.error('初始化数据失败:', err);
            this.data = {
                income: 0,
                disposable: 0,
                budgetItems: [],
                expenses: []
            };
        }
    },
    
    // 获取当前月份的键 (YYYY-MM)
    getCurrentMonthKey() {
        const year = this.currentMonth.getFullYear();
        const month = String(this.currentMonth.getMonth() + 1).padStart(2, '0');
        return `${year}-${month}`;
    },
    
    // 保存数据到服务器
    async saveData() {
        if (!this.data) return;
        
        const currentKey = this.getCurrentMonthKey();
        try {
            await dataService.saveBudgetData(currentKey, {
                income: this.data.income,
                disposable: this.data.disposable,
                budgetItems: this.data.budgetItems,
                expenses: this.data.expenses
            });
        } catch (err) {
            console.error('保存数据失败:', err);
        }
    },
    
    // 更新月收入
    async updateIncome(amount) {
        if (!this.data) return;
        
        this.data.income = parseFloat(amount);
        await this.saveData();
        return this.data.income;
    },
    
    // 更新可支配金额
    async updateDisposable(amount) {
        if (!this.data) return;
        
        this.data.disposable = parseFloat(amount);
        await this.saveData();
        return this.data.disposable;
    },
    
    // 添加预算项目
    async addBudgetItem(name, amount) {
        if (!this.data) return;
        
        const newItem = {
            id: Date.now().toString(),
            name,
            amount: parseFloat(amount),
            used: 0
        };
        this.data.budgetItems.push(newItem);
        await this.saveData();
        return newItem;
    },
    
    // 更新预算项目
    async updateBudgetItem(id, name, amount) {
        if (!this.data) return;
        
        const item = this.data.budgetItems.find(item => item.id === id);
        if (item) {
            item.name = name;
            item.amount = parseFloat(amount);
            await this.saveData();
            return item;
        }
        return null;
    },
    
    // 删除预算项目
    async deleteBudgetItem(id) {
        if (!this.data) return;
        
        this.data.budgetItems = this.data.budgetItems.filter(item => item.id !== id);
        // 同时删除关联的支出记录
        this.data.expenses = this.data.expenses.filter(expense => expense.budgetId !== id);
        await this.saveData();
    },
    
    // 添加支出记录
    async addExpense(date, budgetId, amount, note) {
        if (!this.data) return;
        
        const newExpense = {
            id: Date.now().toString(),
            date,
            budgetId,
            amount: parseFloat(amount),
            note
        };
        this.data.expenses.push(newExpense);
        
        // 更新预算项目的已使用金额
        const budgetItem = this.data.budgetItems.find(item => item.id === budgetId);
        if (budgetItem) {
            budgetItem.used += parseFloat(amount);
        }
        
        await this.saveData();
        return newExpense;
    },
    
    // 更新支出记录
    async updateExpense(id, date, budgetId, amount, note) {
        if (!this.data) return;
        
        const expense = this.data.expenses.find(exp => exp.id === id);
        if (expense) {
            // 先减去旧金额
            const oldBudgetId = expense.budgetId;
            const oldAmount = expense.amount;
            
            const oldBudgetItem = this.data.budgetItems.find(item => item.id === oldBudgetId);
            if (oldBudgetItem) {
                oldBudgetItem.used -= oldAmount;
            }
            
            // 更新支出信息
            expense.date = date;
            expense.budgetId = budgetId;
            expense.amount = parseFloat(amount);
            expense.note = note;
            
            // 加上新金额
            const newBudgetItem = this.data.budgetItems.find(item => item.id === budgetId);
            if (newBudgetItem) {
                newBudgetItem.used += parseFloat(amount);
            }
            
            await this.saveData();
            return expense;
        }
        return null;
    },
    
    // 删除支出记录
    async deleteExpense(id) {
        if (!this.data) return;
        
        const expense = this.data.expenses.find(exp => exp.id === id);
        if (expense) {
            // 减去已使用金额
            const budgetItem = this.data.budgetItems.find(item => item.id === expense.budgetId);
            if (budgetItem) {
                budgetItem.used -= expense.amount;
            }
            
            // 删除支出记录
            this.data.expenses = this.data.expenses.filter(exp => exp.id !== id);
            await this.saveData();
        }
    },
    
    // 切换到上一个月
    async prevMonth() {
        this.currentMonth.setMonth(this.currentMonth.getMonth() - 1);
        await this.init(); // 从服务器加载新月份数据
    },
    
    // 切换到下一个月
    async nextMonth() {
        this.currentMonth.setMonth(this.currentMonth.getMonth() + 1);
        await this.init(); // 从服务器加载新月份数据
    },
    
    // 其他方法保持不变...
    getTotalBudget() {
        if (!this.data) return 0;
        return this.data.budgetItems.reduce((total, item) => total + item.amount, 0);
    },
    
    getTotalSpent() {
        if (!this.data) return 0;
        return this.data.budgetItems.reduce((total, item) => total + item.used, 0);
    },
    
    getRemainingBudget() {
        if (!this.data) return 0;
        return this.data.disposable - this.getTotalBudget();
    },
    
    getRemainingAmount() {
        if (!this.data) return 0;
        return this.data.income - this.data.disposable;
    },
    
    getHealthScore() {
        if (!this.data || this.data.income === 0) return 0;
        
        const remainingRatio = this.getRemainingAmount() / this.data.income;
        let score = remainingRatio * 100;
        return Math.max(0, Math.min(100, Math.round(score)));
    }
};

// UI控制器 - 添加认证相关UI处理
const uiController = {
    // 初始化UI
    async init() {
        // 检查用户登录状态
        if (authService.isLoggedIn()) {
            await this.handleLoggedIn();
        } else {
            this.showLoginUI();
        }
        
        this.bindAuthEvents();
    },
    
    // 处理用户已登录状态
    async handleLoggedIn() {
        // 获取用户信息
        const user = await authService.getCurrentUser();
        if (!user) {
            this.showLoginUI();
            return;
        }
        
        // 显示用户信息
        document.getElementById('usernameDisplay').textContent = user.username;
        
        // 切换UI显示
        document.getElementById('mainContent').classList.remove('hidden');
        document.getElementById('notLoggedIn').classList.add('hidden');
        document.getElementById('loginBtn').classList.add('hidden');
        document.getElementById('userMenu').classList.remove('hidden');
        document.getElementById('monthSelectContainer').classList.remove('hidden');
        document.getElementById('themeToggleBtn').classList.remove('hidden');
        
        // 初始化应用数据和UI
        await appData.init();
        this.initMonthSelect();
        this.updateMonthDisplay();
        this.renderAll();
        this.bindEvents();
        
        // 处理窗口大小变化时重绘图表
        window.addEventListener('resize', () => {
            this.renderCharts();
        });
    },
    
    // 显示登录UI
    showLoginUI() {
        document.getElementById('mainContent').classList.add('hidden');
        document.getElementById('notLoggedIn').classList.remove('hidden');
        document.getElementById('loginBtn').classList.remove('hidden');
        document.getElementById('userMenu').classList.add('hidden');
        document.getElementById('monthSelectContainer').classList.add('hidden');
        document.getElementById('themeToggleBtn').classList.add('hidden');
    },
    
    // 绑定认证相关事件
    bindAuthEvents() {
        // 显示登录/注册模态框
        document.getElementById('loginBtn').addEventListener('click', () => {
            this.showAuthModal('login');
        });
        
        document.getElementById('showLoginBtn').addEventListener('click', () => {
            this.showAuthModal('login');
        });
        
        // 关闭认证模态框
        document.getElementById('closeAuthModal').addEventListener('click', () => {
            this.hideAuthModal();
        });
        
        // 切换登录/注册模式
        document.getElementById('authToggle').addEventListener('click', () => {
            const currentMode = document.getElementById('authModalTitle').textContent === '登录' ? 'login' : 'register';
            const newMode = currentMode === 'login' ? 'register' : 'login';
            this.showAuthModal(newMode);
        });
        
        // 提交认证表单
        document.getElementById('authSubmit').addEventListener('click', async () => {
            const mode = document.getElementById('authModalTitle').textContent === '登录' ? 'login' : 'register';
            const email = document.getElementById('authEmail').value;
            const password = document.getElementById('authPassword').value;
            
            try {
                if (mode === 'login') {
                    await authService.login(email, password);
                } else {
                    const username = document.getElementById('authUsername').value;
                    await authService.register(username, email, password);
                }
                
                this.hideAuthModal();
                // 清空表单
                document.getElementById('authEmail').value = '';
                document.getElementById('authPassword').value = '';
                document.getElementById('authUsername').value = '';
                
                // 重新初始化应用
                await this.handleLoggedIn();
            } catch (err) {
                alert(err.message);
            }
        });
        
        // 登出
        document.getElementById('logoutBtn').addEventListener('click', () => {
            authService.logout();
            this.showLoginUI();
        });
    },
    
    // 显示认证模态框
    showAuthModal(mode) {
        const modal = document.getElementById('authModal');
        const title = document.getElementById('authModalTitle');
        const toggleText = document.getElementById('authToggleText');
        const toggleBtn = document.getElementById('authToggle');
        const usernameLabel = document.getElementById('usernameLabel');
        const usernameInput = document.getElementById('authUsername');
        
        if (mode === 'login') {
            title.textContent = '登录';
            toggleText.textContent = '还没有账号？';
            toggleBtn.textContent = '注册';
            usernameLabel.classList.add('hidden');
            usernameInput.classList.add('hidden');
        } else {
            title.textContent = '注册';
            toggleText.textContent = '已有账号？';
            toggleBtn.textContent = '登录';
            usernameLabel.classList.remove('hidden');
            usernameInput.classList.remove('hidden');
        }
        
        modal.classList.remove('hidden');
    },
    
    // 隐藏认证模态框
    hideAuthModal() {
        const modal = document.getElementById('authModal');
        modal.classList.add('hidden');
    },
    
    // 其他原有方法保持不变...
    initMonthSelect() {
        const select = document.getElementById('monthSelect');
        select.innerHTML = '';
        
        const now = new Date();
        for (let i = -12; i <= 12; i++) {
            const date = new Date(now.getFullYear(), now.getMonth() + i, 1);
            const year = date.getFullYear();
            const month = date.getMonth() + 1;
            const key = `${year}-${String(month).padStart(2, '0')}`;
            const option = document.createElement('option');
            option.value = key;
            option.textContent = `${year}年${month}月`;
            select.appendChild(option);
        }
        
        select.value = appData.getCurrentMonthKey();
    },
    
    updateMonthDisplay() {
        const year = appData.currentMonth.getFullYear();
        const month = appData.currentMonth.getMonth() + 1;
        document.getElementById('currentMonthDisplay').textContent = `${year}年${month}月`;
        document.getElementById('monthSelect').value = appData.getCurrentMonthKey();
    },
    
    async renderAll() {
        this.renderIncome();
        this.renderDisposable();
        this.renderBudgetItems();
        this.renderExpenses();
        this.renderSummary();
        this.renderCharts();
        this.updateExpenseItemSelect();
    },
    
    // 其他方法...
    renderIncome() {
        if (!appData.data) return;
        document.getElementById('monthlyIncome').textContent = `¥${appData.data.income.toFixed(2)}`;
        document.getElementById('incomeAmount').value = appData.data.income || '';
    },
    
    // 绑定原有事件
    bindEvents() {
        // 月份选择器
        document.getElementById('monthSelect').addEventListener('change', async (e) => {
            const [year, month] = e.target.value.split('-').map(Number);
            appData.currentMonth = new Date(year, month - 1, 1);
            await appData.init();
            this.updateMonthDisplay();
            this.renderAll();
        });
        
        // 上一个月/下一个月按钮
        document.getElementById('prevMonth').addEventListener('click', async () => {
            await appData.prevMonth();
            this.updateMonthDisplay();
            this.renderAll();
        });
        
        document.getElementById('nextMonth').addEventListener('click', async () => {
            await appData.nextMonth();
            this.updateMonthDisplay();
            this.renderAll();
        });
        
        // 编辑月收入
        document.getElementById('editIncome').addEventListener('click', () => {
            this.showModal('incomeModal');
        });
        
        // 关闭收入模态框
        document.getElementById('closeIncomeModal').addEventListener('click', () => {
            this.hideModal('incomeModal');
        });
        
        // 保存月收入
        document.getElementById('saveIncome').addEventListener('click', async () => {
            const amount = document.getElementById('incomeAmount').value;
            if (amount) {
                await appData.updateIncome(amount);
                this.renderIncome();
                this.renderSummary();
                this.renderCharts();
                this.hideModal('incomeModal');
            }
        });
        
        // 其他原有事件绑定...
    },
    
    // 其他方法保持不变...
    renderDisposable() {
        if (!appData.data) return;
        document.getElementById('disposableAmount').textContent = `¥${appData.data.disposable.toFixed(2)}`;
        document.getElementById('disposableAmountInput').value = appData.data.disposable || '';
    },
    
    renderBudgetItems() {
        if (!appData.data) return;
        
        const data = appData.data;
        const tableBody = document.getElementById('budgetItemsTable');
        
        if (data.budgetItems.length === 0) {
            tableBody.innerHTML = `
                <tr class="text-center text-gray-500">
                    <td colspan="5" class="py-6">请添加预算项目</td>
                </tr>
            `;
            return;
        }
        
        tableBody.innerHTML = '';
        data.budgetItems.forEach(item => {
            const remaining = item.amount - item.used;
            const usagePercentage = item.amount > 0 ? (item.used / item.amount) * 100 : 0;
            
            let progressColor = 'bg-secondary';
            if (usagePercentage > 80) progressColor = 'bg-accent';
            if (usagePercentage > 100) progressColor = 'bg-danger';
            
            const row = document.createElement('tr');
            row.className = 'border-b border-gray-100 hover:bg-gray-50 transition-colors';
            row.innerHTML = `
                <td class="py-2 px-3">${item.name}</td>
                <td class="py-2 px-3">¥${item.amount.toFixed(2)}</td>
                <td class="py-2 px-3">¥${item.used.toFixed(2)}</td>
                <td class="py-2 px-3">
                    <div class="flex flex-col">
                        <span>¥${remaining.toFixed(2)}</span>
                        <div class="w-full bg-gray-200 rounded-full h-2 mt-1">
                            <div class="${progressColor} h-2 rounded-full" style="width: ${Math.min(100, usagePercentage)}%"></div>
                        </div>
                    </div>
                </td>
                <td class="py-2 px-3">
                    <div class="flex space-x-2">
                        <button class="edit-budget-item text-primary hover:text-primary/80" data-id="${item.id}">
                            <i class="fa fa-pencil"></i>
                        </button>
                        <button class="delete-budget-item text-danger hover:text-danger/80" data-id="${item.id}">
                            <i class="fa fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            tableBody.appendChild(row);
        });
    },
    
    // 其他方法实现...
    renderExpenses() {
        if (!appData.data) return;
        
        const data = appData.data;
        const tableBody = document.getElementById('expensesTable');
        
        const sortedExpenses = [...data.expenses].sort((a, b) => new Date(b.date) - new Date(a.date));
        
        if (sortedExpenses.length === 0) {
            tableBody.innerHTML = `
                <tr class="text-center text-gray-500">
                    <td colspan="5" class="py-6">暂无支出记录</td>
                </tr>
            `;
            return;
        }
        
        tableBody.innerHTML = '';
        sortedExpenses.forEach(expense => {
            const budgetItem = data.budgetItems.find(item => item.id === expense.budgetId);
            const itemName = budgetItem ? budgetItem.name : '未知项目';
            
            const row = document.createElement('tr');
            row.className = 'border-b border-gray-100 hover:bg-gray-50 transition-colors';
            row.innerHTML = `
                <td class="py-2 px-3">${this.formatDate(expense.date)}</td>
                <td class="py-2 px-3">${itemName}</td>
                <td class="py-2 px-3">¥${expense.amount.toFixed(2)}</td>
                <td class="py-2 px-3">${expense.note || '-'}</td>
                <td class="py-2 px-3">
                    <div class="flex space-x-2">
                        <button class="edit-expense text-primary hover:text-primary/80" data-id="${expense.id}">
                            <i class="fa fa-pencil"></i>
                        </button>
                        <button class="delete-expense text-danger hover:text-danger/80" data-id="${expense.id}">
                            <i class="fa fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            tableBody.appendChild(row);
        });
    },
    
    renderSummary() {
        document.getElementById('totalBudget').textContent = `¥${appData.getTotalBudget().toFixed(2)}`;
        document.getElementById('remainingBudget').textContent = `¥${appData.getRemainingBudget().toFixed(2)}`;
        document.getElementById('remainingAmount').textContent = `¥${appData.getRemainingAmount().toFixed(2)}`;
        
        const healthScore = appData.getHealthScore();
        document.getElementById('healthScore').textContent = `${healthScore}%`;
        
        let healthDesc = '';
        if (healthScore === 0) {
            healthDesc = '请输入月收入和预算数据以获取分析';
        } else if (healthScore < 30) {
            healthDesc = '财务状况不佳，可储蓄金额较少';
        } else if (healthScore < 60) {
            healthDesc = '财务状况一般，建议适当增加储蓄';
        } else if (healthScore < 80) {
            healthDesc = '财务状况良好，储蓄比例合理';
        } else {
            healthDesc = '财务状况优秀，储蓄比例较高';
        }
        document.getElementById('healthDescription').textContent = healthDesc;
    },
    
    renderCharts() {
        this.renderBudgetChart();
        this.renderTrendChart();
        this.renderHealthChart();
    },
    
    renderBudgetChart() {
        if (!appData.data) return;
        
        const data = appData.data;
        const ctx = document.getElementById('budgetChart').getContext('2d');
        
        const labels = data.budgetItems.map(item => item.name);
        const budgetData = data.budgetItems.map(item => item.amount);
        const usedData = data.budgetItems.map(item => item.used);
        
        const isMobile = window.innerWidth < 768;
        
        if (window.budgetChartInstance) {
            window.budgetChartInstance.destroy();
        }
        
        window.budgetChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    label: '预算金额',
                    data: budgetData,
                    backgroundColor: [
                        'rgba(59, 130, 246, 0.7)',
                        'rgba(16, 185, 129, 0.7)',
                        'rgba(245, 158, 11, 0.7)',
                        'rgba(239, 68, 68, 0.7)',
                        'rgba(139, 92, 246, 0.7)',
                        'rgba(236, 72, 153, 0.7)',
                        'rgba(249, 115, 22, 0.7)'
                    ],
                    borderColor: [
                        'rgba(59, 130, 246, 1)',
                        'rgba(16, 185, 129, 1)',
                        'rgba(245, 158, 11, 1)',
                        'rgba(239, 68, 68, 1)',
                        'rgba(139, 92, 246, 1)',
                        'rgba(236, 72, 153, 1)',
                        'rgba(249, 115, 22, 1)'
                    ],
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: isMobile ? 'bottom' : 'right',
                        labels: {
                            boxWidth: 12,
                            font: {
                                size: isMobile ? 10 : 11
                            }
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                const label = context.label || '';
                                const value = context.raw || 0;
                                const used = usedData[context.dataIndex] || 0;
                                return `${label}: 预算 ¥${value.toFixed(2)} (已用 ¥${used.toFixed(2)})`;
                            }
                        }
                    }
                }
            }
        });
    },
    
    // 其他图表渲染方法...
    renderTrendChart() {
        const ctx = document.getElementById('trendChart').getContext('2d');
        
        const monthsData = [];
        const currentDate = new Date(appData.currentMonth);
        
        // 这里需要修改为从服务器获取多个月份数据
        // 简化实现，使用当前月份数据模拟
        for (let i = 5; i >= 0; i--) {
            const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
            const year = date.getFullYear();
            const month = date.getMonth() + 1;
            const key = `${year}-${String(month).padStart(2, '0')}`;
            
            // 实际应用中应该从服务器获取每个月的数据
            monthsData.push({
                month: `${year}年${month}月`,
                income: appData.data?.income || 0,
                disposable: appData.data?.disposable || 0,
                budget: appData.getTotalBudget()
            });
        }
        
        const isMobile = window.innerWidth < 768;
        
        if (window.trendChartInstance) {
            window.trendChartInstance.destroy();
        }
        
        window.trendChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: monthsData.map(item => item.month),
                datasets: [
                    {
                        label: '月收入',
                        data: monthsData.map(item => item.income),
                        borderColor: 'rgba(59, 130, 246, 1)',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        tension: 0.3,
                        fill: true
                    },
                    {
                        label: '可支配金额',
                        data: monthsData.map(item => item.disposable),
                        borderColor: 'rgba(16, 185, 129, 1)',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        tension: 0.3,
                        fill: true
                    },
                    {
                        label: '总预算',
                        data: monthsData.map(item => item.budget),
                        borderColor: 'rgba(239, 68, 68, 1)',
                        backgroundColor: 'rgba(239, 68, 68, 0.1)',
                        tension: 0.3,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: function(value) {
                                return '¥' + value;
                            },
                            font: {
                                size: isMobile ? 9 : 11
                            }
                        }
                    },
                    x: {
                        ticks: {
                            font: {
                                size: isMobile ? 9 : 11
                            }
                        }
                    }
                },
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            font: {
                                size: isMobile ? 9 : 11
                            }
                        }
                    }
                }
            }
        });
    },
    
    renderHealthChart() {
        const ctx = document.getElementById('healthChart').getContext('2d');
        const healthScore = appData.getHealthScore();
        
        let color = 'rgba(239, 68, 68, 0.7)';
        if (healthScore > 30) color = 'rgba(245, 158, 11, 0.7)';
        if (healthScore > 70) color = 'rgba(16, 185, 129, 0.7)';
        
        if (window.healthChartInstance) {
            window.healthChartInstance.destroy();
        }
        
        window.healthChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                datasets: [{
                    data: [healthScore, 100 - healthScore],
                    backgroundColor: [
                        color,
                        'rgba(203, 213, 225, 0.3)'
                    ],
                    borderWidth: 0,
                    cutout: '80%'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        enabled: false
                    }
                }
            }
        });
    },
    
    updateExpenseItemSelect() {
        if (!appData.data) return;
        
        const data = appData.data;
        const select = document.getElementById('expenseItem');
        const currentValue = select.value;
        
        const firstOption = select.options[0];
        
        select.innerHTML = '';
        select.appendChild(firstOption);
        
        data.budgetItems.forEach(item => {
            const option = document.createElement('option');
            option.value = item.id;
            option.textContent = `${item.name} (预算: ¥${item.amount.toFixed(2)})`;
            select.appendChild(option);
        });
        
        if (currentValue) {
            select.value = currentValue;
        }
    },
    
    showModal(modalId) {
        const modal = document.getElementById(modalId);
        const modalContent = document.getElementById(`${modalId}Content`);
        
        if (!modal || !modalContent) {
            console.error(`Modal elements not found: ${modalId} or ${modalId}Content`);
            return;
        }
        
        modal.classList.remove('hidden');
        setTimeout(() => {
            modalContent.classList.remove('scale-95', 'opacity-0');
            modalContent.classList.add('scale-100', 'opacity-100', 'transition-all', 'duration-300');
        }, 10);
        
        document.body.style.overflow = 'hidden';
    },
    
    hideModal(modalId) {
        const modal = document.getElementById(modalId);
        const modalContent = document.getElementById(`${modalId}Content`);
        
        if (!modal || !modalContent) {
            console.error(`Modal elements not found: ${modalId} or ${modalId}Content`);
            return;
        }
        
        modalContent.classList.remove('scale-100', 'opacity-100');
        modalContent.classList.add('scale-95', 'opacity-0');
        
        setTimeout(() => {
            modal.classList.add('hidden');
            document.body.style.overflow = '';
        }, 300);
    },
    
    formatDate(dateString) {
        const date = new Date(dateString);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }
};

// 初始化应用
document.addEventListener('DOMContentLoaded', () => {
    uiController.init();
});
    