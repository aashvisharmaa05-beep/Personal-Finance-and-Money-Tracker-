// --- Data Migration & Initialization ---
if (!localStorage.getItem('fintrack_data') && localStorage.getItem('transactions')) {
    const old = JSON.parse(localStorage.getItem('transactions'));
    const newlyFormatted = old.map(t => ({
        ...t,
        id: t.id.toString(),
        date: new Date().toLocaleDateString()
    }));
    localStorage.setItem('fintrack_data', JSON.stringify(newlyFormatted));
}

let transactions = JSON.parse(localStorage.getItem('fintrack_data')) || [];
let currentCurrency = localStorage.getItem('fintrack_currency') || '$';

const exchangeRates = {
    '$': 1,
    '€': 0.92,
    '£': 0.79,
    '₹': 83.00,
    '¥': 151.50
};

function saveTransactions() {
    localStorage.setItem('fintrack_data', JSON.stringify(transactions));
}

function formatMoney(amountInUSD) {
    const rate = exchangeRates[currentCurrency] || 1;
    const converted = amountInUSD * rate;

    const isZeroDecimal = currentCurrency === '¥';
    const absConverted = Math.abs(converted);
    const fixed = isZeroDecimal ? Math.round(absConverted).toString() : absConverted.toFixed(2);

    const parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    return currentCurrency + parts.join('.');
}

function generateID() {
    return Math.floor(Math.random() * 100000000).toString();
}

// Add Transaction (Shared function)
function addTransaction(desc, amount, type) {
    const inputtedAmount = parseFloat(amount);
    const rate = exchangeRates[currentCurrency] || 1;
    const amountInUSD = inputtedAmount / rate;

    const transaction = {
        id: generateID(),
        text: desc,
        amount: type === 'expense' ? -Math.abs(amountInUSD) : Math.abs(amountInUSD),
        date: new Date().toLocaleDateString()
    };
    transactions.push(transaction);
    saveTransactions();
}

function deleteTransaction(id) {
    transactions = transactions.filter(t => t.id !== id);
    saveTransactions();

    // Refresh current view
    if (document.getElementById('dashboard-view')) initDashboard();
    if (document.getElementById('transactions-view')) initTransactions();
    if (document.getElementById('analytics-view')) initAnalytics();
}

// Ensure globally accessible for inline onclick
window.deleteTransaction = deleteTransaction;

// --- Dashboard Logic ---
function initDashboard() {
    const dashBalance = document.getElementById('dashboard-balance');
    const dashIncome = document.getElementById('dashboard-income');
    const dashExpense = document.getElementById('dashboard-expense');
    const recentList = document.getElementById('recent-transactions');

    if (!dashBalance) return; // Not on dashboard

    // Calculate totals
    const amounts = transactions.map(t => t.amount);
    const total = amounts.reduce((acc, item) => (acc += item), 0);
    const income = amounts.filter(item => item > 0).reduce((acc, item) => (acc += item), 0);
    const expense = amounts.filter(item => item < 0).reduce((acc, item) => (acc += item), 0) * -1;

    dashBalance.innerText = (total < 0 ? '-' : '') + formatMoney(total);
    dashIncome.innerText = '+' + formatMoney(income);
    dashExpense.innerText = '-' + formatMoney(expense);

    // Render Recent (last 5)
    recentList.innerHTML = '';
    const recent = [...transactions].reverse().slice(0, 5);

    if (recent.length === 0) {
        recentList.innerHTML = '<p style="color: var(--text-muted); padding: 10px 0;">No transactions yet. Add one to see it here.</p>';
    }

    recent.forEach(t => {
        const isExp = t.amount < 0;
        const iconClass = isExp ? 'down' : 'up';
        const iconHtml = isExp ? '<i class="ph ph-trend-down"></i>' : '<i class="ph ph-trend-up"></i>';

        recentList.innerHTML += `
            <div class="tx-item">
                <div class="tx-left">
                    <div class="tx-icon ${iconClass}">
                        ${iconHtml}
                    </div>
                    <div class="tx-details">
                        <h4>${t.text}</h4>
                        <p>${t.date}</p>
                    </div>
                </div>
                <div class="tx-right">
                    <div class="tx-amount ${iconClass}">${isExp ? '-' : '+'}${formatMoney(t.amount)}</div>
                    <button class="delete-btn" onclick="deleteTransaction('${t.id}')">
                        <i class="ph ph-trash"></i>
                    </button>
                </div>
            </div>
        `;
    });

    // Form logic
    const form = document.getElementById('quick-add-form');
    if (form) {
        // Clone to clear previous event listeners
        const newForm = form.cloneNode(true);
        form.parentNode.replaceChild(newForm, form);

        newForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const desc = document.getElementById('desc').value;
            const amt = document.getElementById('amt').value;
            const type = document.getElementById('type').value;

            if (desc.trim() && amt.trim()) {
                addTransaction(desc, amt, type);
                newForm.reset();
                initDashboard();
            }
        });
    }
}

// --- Transactions Logic ---
function initTransactions() {
    const list = document.getElementById('full-transactions-list');
    if (!list) return;

    list.innerHTML = '';
    const all = [...transactions].reverse();

    if (all.length === 0) {
        list.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 40px; color: var(--text-muted);">No transactions found.</td></tr>';
    }

    all.forEach(t => {
        const isExp = t.amount < 0;
        const typeBadge = isExp
            ? '<span style="padding: 6px 12px; border-radius: 20px; background: rgba(239, 68, 68, 0.1); color: var(--expense); font-size: 0.8rem; font-weight: 600;">Expense</span>'
            : '<span style="padding: 6px 12px; border-radius: 20px; background: rgba(16, 185, 129, 0.1); color: var(--income); font-size: 0.8rem; font-weight: 600;">Income</span>';

        list.innerHTML += `
            <tr>
                <td style="color: var(--text-muted);">${t.date || '-'}</td>
                <td style="font-weight: 500; font-size: 1.05rem;">${t.text}</td>
                <td>${typeBadge}</td>
                <td style="text-align: right; font-weight: 600; font-size: 1.1rem; color: ${isExp ? 'var(--expense)' : 'var(--income)'}">${isExp ? '-' : '+'}${formatMoney(t.amount)}</td>
                <td style="text-align: center;">
                     <button class="delete-btn" onclick="deleteTransaction('${t.id}')">
                        <i class="ph ph-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    });
}

// --- Analytics Logic ---
let myChart = null;
function initAnalytics() {
    const canvas = document.getElementById('doughnutChart');
    if (!canvas) return;

    const amounts = transactions.map(t => t.amount);
    const total = amounts.reduce((acc, item) => (acc += item), 0);
    const income = amounts.filter(item => item > 0).reduce((acc, item) => (acc += item), 0);
    const expense = amounts.filter(item => item < 0).reduce((acc, item) => (acc += item), 0) * -1;

    document.getElementById('net-cashflow').innerText = (total < 0 ? '-' : '') + formatMoney(total);
    // document.getElementById('net-cashflow').style.color = total < 0 ? 'var(--expense)' : 'var(--income)';
    document.getElementById('total-count').innerText = transactions.length;

    // Chart Setup
    const ctx = canvas.getContext('2d');
    if (myChart) {
        myChart.destroy();
    }

    const rate = exchangeRates[currentCurrency] || 1;
    myChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Income', 'Expense'],
            datasets: [{
                data: [income * rate, expense * rate],
                backgroundColor: ['#10b981', '#ef4444'],
                borderWidth: 0,
                hoverOffset: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '75%',
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#ffffff', padding: 25, font: { family: 'Inter', size: 14 } }
                },
                tooltip: {
                    backgroundColor: 'rgba(0,0,0,0.8)',
                    titleFont: { family: 'Inter', size: 14 },
                    bodyFont: { family: 'Inter', size: 14 },
                    padding: 12,
                    cornerRadius: 8
                }
            }
        }
    });

    if (transactions.length === 0) {
        // Dummy data for empty state viewing
        myChart.data.datasets[0].data = [1, 1];
        myChart.data.datasets[0].backgroundColor = ['rgba(255,255,255,0.05)', 'rgba(255,255,255,0.02)'];
        myChart.update();
    }
}

// --- Add Transaction Logic ---
function initAddTransaction() {
    const form = document.getElementById('add-form-page');
    if (form) {
        const newForm = form.cloneNode(true);
        form.parentNode.replaceChild(newForm, form);

        newForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const desc = document.getElementById('desc-page').value;
            const amt = document.getElementById('amt-page').value;
            const type = document.getElementById('type-page').value;

            if (desc.trim() && amt.trim()) {
                addTransaction(desc, amt, type);
                newForm.reset();

                const addMessages = document.getElementById('add-messages');
                if (addMessages) {
                    addMessages.style.color = "var(--income)";
                    addMessages.innerText = "Transaction added successfully!";
                    setTimeout(() => { addMessages.innerText = ""; }, 3000);
                }
            }
        });
    }
}

// --- Monthly Report Logic ---
function initMonthly() {
    const monthlyList = document.getElementById('monthly-list');
    if (!monthlyList) return;

    const grouped = {};
    transactions.forEach(t => {
        const d = new Date(t.date);
        if (isNaN(d)) return;
        const monthYear = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });

        if (!grouped[monthYear]) {
            grouped[monthYear] = { income: 0, expense: 0 };
        }

        if (t.amount > 0) grouped[monthYear].income += t.amount;
        else grouped[monthYear].expense += Math.abs(t.amount);
    });

    monthlyList.innerHTML = '';

    // Sort keys (newest month first)
    const sortedKeys = Object.keys(grouped).sort((a, b) => new Date(b) - new Date(a));

    if (sortedKeys.length === 0) {
        monthlyList.innerHTML = '<p style="color: var(--text-muted); padding: 20px;">No transaction data available yet.</p>';
        return;
    }

    sortedKeys.forEach(key => {
        const data = grouped[key];
        const net = data.income - data.expense;
        const netColor = net < 0 ? 'var(--expense)' : 'var(--income)';
        const sign = net < 0 ? '-' : '+';

        monthlyList.innerHTML += `
            <div class="card" style="margin-bottom: 24px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid var(--border-color); padding-bottom: 16px;">
                    <h3 style="font-size: 1.3rem; font-weight: 600;">${key}</h3>
                    <div style="text-align: right;">
                        <span style="font-size: 0.9rem; color: var(--text-muted);">Net Flow</span>
                        <h4 style="color: ${netColor}; font-size: 1.4rem;">${sign}${formatMoney(Math.abs(net))}</h4>
                    </div>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px;">
                    <div style="background: rgba(16, 185, 129, 0.05); padding: 20px; border-radius: 16px; border: 1px solid rgba(16, 185, 129, 0.2);">
                        <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 4px;">Earned</p>
                        <p style="color: var(--income); font-weight: 600; font-size: 1.25rem;">+${formatMoney(data.income)}</p>
                    </div>
                    <div style="background: rgba(239, 68, 68, 0.05); padding: 20px; border-radius: 16px; border: 1px solid rgba(239, 68, 68, 0.2);">
                        <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 4px;">Spent</p>
                        <p style="color: var(--expense); font-weight: 600; font-size: 1.25rem;">-${formatMoney(data.expense)}</p>
                    </div>
                </div>
            </div>
        `;
    });
}

// Initialize based on what view is rendered
window.addEventListener('DOMContentLoaded', () => {
    const currSelect = document.getElementById('currency-changer');
    if (currSelect) {
        currSelect.value = currentCurrency;
        currSelect.addEventListener('change', (e) => {
            currentCurrency = e.target.value;
            localStorage.setItem('fintrack_currency', currentCurrency);
            // Re-render
            if (document.getElementById('dashboard-view')) initDashboard();
            if (document.getElementById('transactions-view')) initTransactions();
            if (document.getElementById('analytics-view')) initAnalytics();
            if (document.getElementById('monthly-view')) initMonthly();
        });
    }

    initDashboard();
    initTransactions();
    initAnalytics();
    initAddTransaction();
    initMonthly();
});
