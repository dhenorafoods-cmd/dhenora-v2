import { supabase } from './supabase-client.js';
import './api.js';    // Gives us window.api
import './utils.js';  // Gives us window.esc, window.inr, window.fmtDate

// ==========================================
// 1. ADMIN AUTH GATE (Runs immediately)
// ==========================================
(async function checkAdminAuth() {
    try {
        const { data: { session }, error: authError } = await supabase.auth.getSession();
        
        if (authError || !session) {
            alert("Access Denied. Please log in.");
            window.location.replace('/login.html'); // Redirect to login page
            return;
        }

        // Check if the user has the 'admin' role in the database
        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', session.user.id)
            .single();

        if (profileError || profile?.role !== 'admin') {
            alert("Access Denied. You do not have administrator privileges.");
            window.location.replace('/'); // Redirect to storefront
            return;
        }

        console.log("✅ Admin verified. Loading dashboard...");
        initDashboard();

    } catch (err) {
        console.error("Auth Error:", err);
        window.location.replace('/login.html');
    }
})();

// ==========================================
// 2. DASHBOARD INITIALIZATION
// ==========================================
function initDashboard() {
    document.body.style.display = 'block'; // Show page only after auth passes (set body to display:none in CSS initially)
    
    // Load initial data
    loadOrders();
    loadProducts();

    // Setup Event Listeners for forms/buttons
    const productForm = document.getElementById('add-product-form');
    if (productForm) {
        productForm.addEventListener('submit', handleAddProduct);
    }

    // Auto-refresh orders every 30 seconds (optional)
    setInterval(loadOrders, 30000);
}

// ==========================================
// 3. FETCH & RENDER ORDERS
// ==========================================
async function loadOrders() {
    const tableBody = document.getElementById('orders-table-body');
    if (!tableBody) return;

    try {
        // Fetch orders from Supabase
        const { data: orders, error } = await supabase
            .from('orders')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        if (!orders || orders.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="6" class="text-center">No orders found.</td></tr>';
            return;
        }

        // Render orders safely using window.esc
        tableBody.innerHTML = orders.map(order => `
            <tr>
                <td>#${order.id.slice(0, 8)}</td>
                <td>${window.fmtDate(order.created_at)}</td>
                <td>${window.esc(order.customer_name || 'Guest')}</td>
                <td>${window.inr(order.total_amount)}</td>
                <td>
                    <span class="badge ${order.payment_status === 'PAID' ? 'bg-green' : 'bg-red'}">
                        ${window.esc(order.payment_status)}
                    </span>
                </td>
                <td>
                    <span class="badge ${order.shipping_status === 'Delivered' ? 'bg-green' : 'bg-gray'}">
                        ${window.esc(order.shipping_status || 'Pending')}
                    </span>
                </td>
                <td>
                    <button onclick="window.viewOrder('${order.id}')" class="btn-sm">View</button>
                    ${order.shipping_status === 'Pending' && order.payment_status === 'PAID' ? 
                        `<button onclick="window.shipOrder('${order.id}')" class="btn-sm btn-blue">Ship via Shadowfax</button>` 
                        : ''}
                </td>
            </tr>
        `).join('');

    } catch (err) {
        console.error("Failed to load orders:", err);
        tableBody.innerHTML = `<tr><td colspan="6" class="text-red">Error loading orders: ${window.esc(err.message)}</td></tr>`;
    }
}

// ==========================================
// 4. SHADOWFAX INTEGRATION (Ship Order)
// ==========================================
window.shipOrder = async function(orderId) {
    if (!confirm("Are you sure you want to generate a Shadowfax waybill for this order?")) return;

    try {
        // This calls your Render backend. The backend talks to Shadowfax API.
        // We pass the order ID so the backend can fetch the details and create the shipment.
        const response = await window.api('/api/shipping/create', {
            method: 'POST',
            body: JSON.stringify({ order_id: orderId })
        });

        if (response.success) {
            alert(`Shipment created! Waybill: ${response.waybill_number}`);
            loadOrders(); // Refresh table
        } else {
            throw new Error(response.error || "Failed to create shipment");
        }
    } catch (err) {
        console.error("Shadowfax Error:", err);
        alert(`Shadowfax Error: ${err.message}`);
    }
};

// ==========================================
// 5. FETCH & RENDER PRODUCTS
// ==========================================
async function loadProducts() {
    const productContainer = document.getElementById('products-list');
    if (!productContainer) return;

    try {
        const { data: products, error } = await supabase
            .from('products')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        productContainer.innerHTML = products.map(product => `
            <div class="product-item">
                <img src="${product.image_url || '/assets/placeholder.png'}" width="50">
                <div>
                    <h4>${window.esc(product.name)}</h4>
                    <p>${window.inr(product.price)} | Stock: ${product.stock_quantity}</p>
                </div>
                <button onclick="window.deleteProduct('${product.id}')" class="btn-sm btn-red">Delete</button>
            </div>
        `).join('');

    } catch (err) {
        console.error("Failed to load products:", err);
        productContainer.innerHTML = `<p class="text-red">Error: ${window.esc(err.message)}</p>`;
    }
}

// ==========================================
// 6. ADD PRODUCT (Form Submit)
// ==========================================
async function handleAddProduct(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = "Adding...";

    try {
        const name = document.getElementById('prod-name').value;
        const price = parseFloat(document.getElementById('prod-price').value);
        const stock = parseInt(document.getElementById('prod-stock').value);
        const image_url = document.getElementById('prod-image').value;

        // Insert into Supabase
        const { error } = await supabase
            .from('products')
            .insert([{ name, price, stock_quantity: stock, image_url, is_active: true }]);

        if (error) throw error;

        alert("Product added successfully!");
        e.target.reset();
        loadProducts(); // Refresh list

    } catch (err) {
        console.error("Add Product Error:", err);
        alert(`Error: ${err.message}`);
    } finally {
        btn.disabled = false;
        btn.textContent = "Add Product";
    }
}

// ==========================================
// 7. VIEW ORDER DETAILS (Placeholder)
// ==========================================
window.viewOrder = function(orderId) {
    // In a full build, this opens a modal with customer address, items, etc.
    alert(`Viewing details for order: ${orderId}`);
};