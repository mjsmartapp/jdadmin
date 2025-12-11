import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.3/firebase-app.js";
import { 
    getAuth, signOut, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword 
} from "https://www.gstatic.com/firebasejs/10.12.3/firebase-auth.js"; 
import { 
    getFirestore, collection, addDoc, getDocs, getDoc, doc, updateDoc, deleteDoc, query, where, orderBy 
} from "https://www.gstatic.com/firebasejs/10.12.3/firebase-firestore.js";
import { 
    getStorage, ref as storageRef, uploadBytes, getDownloadURL 
} from "https://www.gstatic.com/firebasejs/10.12.3/firebase-storage.js";

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyB5jaPVkCwxXiMYhSn0uuW9QSMc-B5C9YY",
  authDomain: "mjsmartapps.firebaseapp.com",
  databaseURL: "https://mjsmartapps-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "mjsmartapps",
  storageBucket: "mjsmartapps.firebasestorage.app",
  messagingSenderId: "1033240518010",
  appId: "1:1033240518010:web:930921011dda1bd56e0ac3",
  measurementId: "G-959VLQSHH2"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

auth.languageCode = 'en';

// --- UTILS ---
const loader = document.getElementById('loader-bar');
window.showLoader = () => { loader.style.display = 'block'; };
window.hideLoader = () => { loader.style.display = 'none'; };

window.showToast = (message, type = 'success') => {
    let container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerText = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
};

// --- DRAWER TOGGLE LOGIC ---
window.toggleDrawer = () => {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('drawer-overlay');
    sidebar.classList.toggle('open');
    overlay.classList.toggle('open');
}

// Auto-close drawer on mobile when a link is clicked
document.addEventListener('DOMContentLoaded', () => {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            if (window.innerWidth <= 768) {
                window.toggleDrawer();
            }
        });
    });
});

// --- VEHICLE DROPDOWN DATA ---
const vehicleDatabase = {
    car: {
        "Maruti Suzuki": ["Swift", "Baleno", "Brezza", "Dzire", "Ertiga", "Alto", "WagonR"],
        "Hyundai": ["Creta", "Venue", "i20", "Grand i10 Nios", "Verna"],
        "Tata": ["Nexon", "Punch", "Harrier", "Safari", "Tiago"],
        "Mahindra": ["Thar", "XUV700", "Scorpio-N", "XUV300"],
        "Toyota": ["Innova Crysta", "Fortuner", "Glanza"],
        "Honda": ["City", "Amaze", "Elevate"]
    },
    bike: {
        "Hero": ["Splendor Plus", "Passion Pro", "Xpulse 200"],
        "Honda": ["Activa 6G", "Shine", "SP 125", "Unicorn"],
        "TVS": ["Jupiter", "Apache RTR 160", "Raider"],
        "Bajaj": ["Pulsar 150", "Pulsar NS200", "Platina"],
        "Royal Enfield": ["Classic 350", "Bullet 350", "Hunter 350"],
        "Yamaha": ["MT-15", "R15 V4", "FZ-S"]
    }
};

// --- AUTH LOGIC (Admin Login) ---
onAuthStateChanged(auth, (user) => {
    if (user) {
        document.getElementById('adminName').innerText = user.displayName || user.email || "Admin";
        loadDashboard();
        closeLoginModal();
    } else {
        window.openLoginModal();
    }
});

window.openLoginModal = () => { 
    document.getElementById('loginOverlay').style.display = 'flex'; 
};
window.closeLoginModal = () => { document.getElementById('loginOverlay').style.display = 'none'; };

// 🔹 Email/Password Login
window.emailLogin = () => {
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value.trim();

    if(!email || !password) return showToast("Please enter email and password", "error");

    showLoader();
    signInWithEmailAndPassword(auth, email, password)
        .then((userCredential) => {
            showToast("Admin Logged In Successfully", "success");
            // onAuthStateChanged will handle UI update
        })
        .catch((error) => {
            showToast("Login Failed: " + error.message, "error");
        })
        .finally(() => hideLoader());
};

window.startGoogleLogin = async () => {
    try { 
        await signInWithPopup(auth, new GoogleAuthProvider()); 
        showToast("Logged in via Google", "success");
    } 
    catch(e) { showToast(e.message, "error"); }
};

window.logout = () => signOut(auth).then(() => window.location.reload());

// --- NAVIGATION ---
window.showSection = (sectionId) => {
    document.querySelectorAll('.content-section').forEach(el => el.classList.add('hidden'));
    document.getElementById(`${sectionId}-view`).classList.remove('hidden');
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    document.querySelector(`.nav-item[data-section="${sectionId}"]`).classList.add('active');
    
    if (sectionId === 'inventory') loadInventory();
    if (sectionId === 'approvals') loadApprovals();
    if (sectionId === 'orders') loadOrders();
    if (sectionId === 'sales') loadSales();
};

// --- DATA LOADING & LOGIC (FIRESTORE) ---

// 1. DASHBOARD
async function loadDashboard() {
    const vRef = collection(db, "vehicles");
    const snapshot = await getDocs(vRef);
    
    let cars=0, bikes=0, pending=0;
    
    snapshot.forEach(doc => {
        const v = doc.data();
        if(v.status === 'pending') pending++;
        if(v.status === 'approved') {
            if(v.type === 'car') cars++;
            if(v.type === 'bike') bikes++;
        }
    });
    
    document.getElementById('stat-cars').innerText = cars;
    document.getElementById('stat-bikes').innerText = bikes;
    document.getElementById('stat-pending').innerText = pending;
    
    if(pending > 0) {
        document.getElementById('badge-pending').innerText = pending;
        document.getElementById('badge-pending').classList.remove('hidden');
    }
    
    calculateRevenue();
}

// 2. INVENTORY (Grid Layout)
window.loadInventory = async () => {
    const filter = document.getElementById('inv-filter-type').value;
    const grid = document.getElementById('inventoryGrid');
    grid.innerHTML = '<p style="color:var(--text-muted); width:100%; text-align:center;">Loading Inventory...</p>';
    
    const q = query(collection(db, "vehicles"), where("status", "==", "approved"));
    const querySnapshot = await getDocs(q);
    
    grid.innerHTML = '';
    let count = 0;

    querySnapshot.forEach(doc => {
        const v = doc.data();
        const key = doc.id;
        
        if (filter === 'all' || v.type === filter) {
            count++;
            grid.innerHTML += `
                <div class="admin-card">
                    <img src="${v.img}" class="admin-card-img" alt="${v.name}">
                    <div class="card-body">
                        <div class="card-subtitle">${v.type.toUpperCase()} • ${v.year}</div>
                        <div class="card-title">${v.name}</div>
                        <div class="card-detail">
                            <span>Mileage:</span> ${v.km} km
                        </div>
                        <div class="card-detail">
                            <span>Seller:</span> ${v.seller?.name || 'Admin'}
                        </div>
                        <div class="card-price">₹${parseInt(v.price).toLocaleString('en-IN')}</div>
                    </div>
                    <div class="card-footer">
                        <button class="btn btn-outline" style="color:var(--danger); border-color:var(--danger);" onclick="deleteVehicle('${key}')">
                            <i class="fa-solid fa-trash"></i> Remove
                        </button>
                    </div>
                </div>
            `;
        }
    });
    
    if(count === 0) grid.innerHTML = '<p style="color:var(--text-muted); text-align:center; grid-column:1/-1;">No inventory found.</p>';
};

window.deleteVehicle = async (key) => {
    if(confirm("Are you sure you want to remove this vehicle?")) {
        await deleteDoc(doc(db, "vehicles", key));
        showToast("Vehicle Removed");
        loadInventory();
        loadDashboard();
    }
};

// 3. PENDING APPROVALS (Grid Layout)
window.loadApprovals = async () => {
    const grid = document.getElementById('approvalsGrid');
    grid.innerHTML = '<p style="color:var(--text-muted); width:100%; text-align:center;">Loading Approvals...</p>';
    
    const q = query(collection(db, "vehicles"), where("status", "==", "pending"));
    const querySnapshot = await getDocs(q);
    
    grid.innerHTML = '';
    let count = 0;

    querySnapshot.forEach(doc => {
        const v = doc.data();
        const key = doc.id;
        count++;
        
        grid.innerHTML += `
            <div class="admin-card">
                <img src="${v.img}" class="admin-card-img" alt="${v.name}">
                <div class="card-body">
                    <div class="card-subtitle">Request from ${v.seller?.name || 'User'}</div>
                    <div class="card-title">${v.name}</div>
                    <div class="card-detail">
                        <span>Submitted Price:</span> ₹${parseInt(v.price).toLocaleString('en-IN')}
                    </div>
                    <div class="card-detail">
                        <span>Submitted By:</span> ${v.submittedBy || 'Unknown'}
                    </div>
                </div>
                <div class="card-footer">
                    <button class="btn btn-primary" onclick="openApprovalModal('${key}')">View & Decide</button>
                </div>
            </div>
        `;
    });
    
    if(count === 0) grid.innerHTML = '<p style="color:var(--text-muted); text-align:center; grid-column:1/-1;">No pending approvals.</p>';
};

// Open the Detail Modal
window.openApprovalModal = async (key) => {
    showLoader();
    try {
        const docRef = doc(db, "vehicles", key);
        const docSnap = await getDoc(docRef);
        
        if(docSnap.exists()) {
            const v = docSnap.data();
            
            document.getElementById('approvalModal').dataset.key = key; 
            
            document.getElementById('rev-seller-name').innerText = v.seller?.name || 'Admin Added';
            document.getElementById('rev-seller-phone').innerText = v.seller?.phone || '-';
            document.getElementById('rev-seller-email').innerText = v.seller?.email || '-';
            document.getElementById('rev-seller-address').innerText = v.seller?.address || 'Not Provided';
            
            document.getElementById('rev-vehicle-name').innerText = v.name;
            document.getElementById('rev-vehicle-type').innerText = v.type.toUpperCase();
            document.getElementById('rev-vehicle-specs').innerText = `${v.year} Model | ${v.km} km | ${v.specs?.fuel || '-'} | ${v.specs?.transmission || '-'}`;
            document.getElementById('rev-vehicle-desc').innerText = v.description;
            
            document.getElementById('rev-admin-price').value = v.price;

            const gallery = document.getElementById('rev-gallery');
            gallery.innerHTML = '';
            
            let images = [];
            if(v.vimages) images = v.vimages.split(',');
            else if(v.img) images = [v.img];
            
            images.forEach(imgUrl => {
                if(imgUrl.trim()) {
                    const img = document.createElement('img');
                    img.src = imgUrl;
                    img.onclick = () => window.open(imgUrl, '_blank');
                    gallery.appendChild(img);
                }
            });

            document.getElementById('approvalOverlay').style.display = 'flex';
        }
    } catch(err) {
        showToast("Error loading details", "error");
        console.error(err);
    } finally {
        hideLoader();
    }
};

window.closeApprovalModal = () => {
    document.getElementById('approvalOverlay').style.display = 'none';
};

window.submitApprovalDecision = async (status) => {
    const key = document.getElementById('approvalModal').dataset.key;
    if(!key) return;

    showLoader();
    try {
        if(status === 'approved') {
            const finalPrice = document.getElementById('rev-admin-price').value;
            if(!finalPrice || finalPrice <= 0) {
                hideLoader();
                return showToast("Please set a valid Selling Price", "error");
            }
            
            await updateDoc(doc(db, "vehicles", key), { 
                status: 'approved',
                price: finalPrice, 
                adminPrice: finalPrice 
            });
            showToast("Vehicle Approved & Published!", "success");
        } else {
            await updateDoc(doc(db, "vehicles", key), { status: 'rejected' });
            showToast("Vehicle Rejected", "error");
        }
        
        closeApprovalModal();
        loadApprovals();
        loadDashboard();
    } catch(err) {
        showToast("Action Failed: " + err.message, "error");
    } finally {
        hideLoader();
    }
};

// 4. ADD VEHICLE (Firestore + Storage)
window.handleVehicleTypeChange = () => {
    const type = document.getElementById('vtype').value;
    const brand = document.getElementById('vbrand');
    const model = document.getElementById('vmodel');
    const body = document.getElementById('vbodytype');
    
    brand.innerHTML = '<option value="">Select Brand</option>';
    model.innerHTML = '<option value="">Select Model</option>';
    brand.disabled = true;
    model.disabled = true;
    body.innerHTML = '';

    if(!type) return;

    brand.disabled = false;

    Object.keys(vehicleDatabase[type]).forEach(b => {
        brand.innerHTML += `<option value="${b}">${b}</option>`;
    });

    if(type === 'car') {
        body.innerHTML = `<option>SUV</option><option>Sedan</option><option>Hatchback</option>`;
    } else {
        body.innerHTML = `<option>Commuter</option><option>Sports</option><option>Cruiser</option><option>Scooter</option>`;
    }
};

window.populateModels = () => {
    const type = document.getElementById('vtype').value;
    const brand = document.getElementById('vbrand').value;
    const model = document.getElementById('vmodel');
    model.innerHTML = '<option value="">Select Model</option>';
    
    if(type && brand && vehicleDatabase[type][brand]) {
        vehicleDatabase[type][brand].forEach(m => {
            model.innerHTML += `<option value="${m}">${m}</option>`;
        });
        model.disabled = false;
    }
};

let selectedFiles = [];
window.handleFileSelection = (e) => {
    const files = Array.from(e.target.files);
    
    if(files.length > 5) {
        showToast("Maximum 5 images allowed.", "error");
        e.target.value = ""; 
        selectedFiles = [];
        document.getElementById('imagePreviewContainer').innerHTML = "";
        return;
    }

    const MAX_SIZE = 2 * 1024 * 1024; // 2MB
    const validFiles = [];
    
    for(let file of files) {
        if(file.size > MAX_SIZE) {
            showToast(`File "${file.name}" exceeds 2MB limit.`, "error");
            e.target.value = "";
            return;
        }
        validFiles.push(file);
    }

    selectedFiles = validFiles;
    
    const box = document.getElementById('imagePreviewContainer');
    box.innerHTML = '';
    
    selectedFiles.forEach(file => {
        const reader = new FileReader();
        reader.onload = (ev) => {
            box.innerHTML += `<img src="${ev.target.result}" style="width:60px; height:60px; object-fit:cover; border-radius:4px;">`;
        };
        reader.readAsDataURL(file);
    });
};

window.addAdminVehicle = async () => {
    showLoader();
    const type = document.getElementById('vtype').value;
    const brand = document.getElementById('vbrand').value;
    const model = document.getElementById('vmodel').value;
    const year = document.getElementById('vyear').value;
    const price = document.getElementById('vprice').value;
    const km = document.getElementById('vkm').value;

    if(!type) { hideLoader(); return showToast("Please select a vehicle type", "error"); }
    if(!brand || !model || !price) { hideLoader(); return showToast("Missing Fields", "error"); }
    if(selectedFiles.length === 0) { hideLoader(); return showToast("Please upload images", "error"); }

    const imageUrls = [];
    try {
        for (let file of selectedFiles) {
            const fileName = `vehicles/${Date.now()}_${file.name}`;
            const fileRef = storageRef(storage, fileName);
            await uploadBytes(fileRef, file);
            const url = await getDownloadURL(fileRef);
            imageUrls.push(url);
        }
    } catch (error) {
        hideLoader();
        return showToast("Image Upload Failed: " + error.message, "error");
    }

    const newVehicle = {
        name: `${brand} ${model}`,
        type, brand, model, year, price, km,
        description: document.getElementById('vdescription').value,
        status: 'approved', 
        seller: { name: 'JD MotoHub (Admin)', phone: '+91 9876543210' },
        img: imageUrls[0], 
        vimages: imageUrls.join(','), 
        specs: {
            fuel: document.getElementById('vfuel').value,
            transmission: document.getElementById('vtransmission').value,
            bodyType: document.getElementById('vbodytype').value
        }
    };

    try {
        await addDoc(collection(db, "vehicles"), newVehicle);
        showToast("Vehicle Added Successfully!");
        document.querySelector('form').reset();
        selectedFiles = [];
        document.getElementById('imagePreviewContainer').innerHTML = '';
        document.getElementById('vtype').value = "";
        handleVehicleTypeChange();
    } catch(err) {
        showToast(err.message, "error");
    } finally {
        hideLoader();
    }
};

// 5. & 6. ORDERS & SALES (Grid Layout)
async function fetchAllOrders() {
    const usersSnapshot = await getDocs(collection(db, "users"));
    let allOrders = [];

    const promises = usersSnapshot.docs.map(async (userDoc) => {
        const userId = userDoc.id;
        const ordersRef = collection(db, `users/${userId}/orders`);
        const ordersSnap = await getDocs(ordersRef);
        
        ordersSnap.forEach(orderDoc => {
            allOrders.push({
                uid: userId,
                orderKey: orderDoc.id,
                ...orderDoc.data()
            });
        });
    });

    await Promise.all(promises);
    return allOrders.sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp));
}

async function loadOrders() {
    const grid = document.getElementById('ordersGrid');
    grid.innerHTML = '<p style="color:var(--text-muted); width:100%; text-align:center;">Loading Orders...</p>';
    
    const orders = await fetchAllOrders();
    const activeOrders = orders.filter(o => o.status === 'processing');
    
    grid.innerHTML = '';
    
    activeOrders.forEach(o => {
        const loanTxt = o.paymentMethod === 'emi' ? `EMI (Down: ₹${o.loanInfo.downPayment})` : 'Full Cash Payment';
        
        grid.innerHTML += `
            <div class="admin-card">
                <div class="card-body">
                    <div class="card-subtitle">Order #${o.orderKey.substring(0,6).toUpperCase()}</div>
                    <div class="card-title">${o.vehicleName}</div>
                    
                    <div class="card-detail"><span>Customer:</span> ${o.buyerInfo.name}</div>
                    <div class="card-detail"><span>Phone:</span> ${o.buyerInfo.phone}</div>
                    <div class="card-detail"><span>Payment:</span> ${loanTxt}</div>
                    
                    <div style="margin-top:10px; color:var(--warning); font-weight:bold; font-size:13px;">
                        <i class="fa-solid fa-clock"></i> Processing
                    </div>
                </div>
                <div class="card-footer">
                    <button class="btn btn-success" onclick="completeOrder('${o.uid}', '${o.orderKey}')">Complete Sale</button>
                    <button class="btn btn-outline" style="color:var(--danger); border-color:var(--danger)" onclick="cancelOrder('${o.uid}', '${o.orderKey}')">Cancel</button>
                </div>
            </div>
        `;
    });
    
    if(grid.innerHTML === '') grid.innerHTML = '<p style="color:var(--text-muted); text-align:center; grid-column:1/-1;">No active customer orders.</p>';
    
    const badge = document.getElementById('badge-orders');
    badge.innerText = activeOrders.length;
    activeOrders.length > 0 ? badge.classList.remove('hidden') : badge.classList.add('hidden');
}

window.completeOrder = async (uid, orderKey) => {
    if(confirm("Mark this order as Completed (Sale Finalized)? This will remove the vehicle from Inventory.")) {
        showLoader(); 
        try {
            const orderRef = doc(db, `users/${uid}/orders/${orderKey}`);
            const orderSnap = await getDoc(orderRef);

            if (!orderSnap.exists()) {
                throw new Error("Order not found");
            }

            const orderData = orderSnap.data();
            const vehicleKey = orderData.vehicleKey;

            await updateDoc(orderRef, { status: 'completed' });

            if (vehicleKey) {
                await deleteDoc(doc(db, "vehicles", vehicleKey));
            }

            showToast("Order Completed & Vehicle Removed from Inventory!");
            loadOrders();
            loadInventory(); 
            loadDashboard(); 
        } catch (error) {
            console.error(error);
            showToast("Error: " + error.message, "error");
        } finally {
            hideLoader();
        }
    }
};

window.cancelOrder = async (uid, orderKey) => {
    if(confirm("Cancel this order?")) {
        await updateDoc(doc(db, `users/${uid}/orders/${orderKey}`), { status: 'cancelled' });
        showToast("Order Cancelled.");
        loadOrders();
    }
};

async function loadSales() {
    const grid = document.getElementById('salesGrid');
    grid.innerHTML = '<p style="color:var(--text-muted); width:100%; text-align:center;">Loading History...</p>';
    
    const orders = await fetchAllOrders();
    const completed = orders.filter(o => o.status === 'completed');
    
    grid.innerHTML = '';
    
    completed.forEach(o => {
        grid.innerHTML += `
            <div class="admin-card">
                <div class="card-body">
                    <div class="card-subtitle">Sold on ${new Date(o.timestamp).toLocaleDateString()}</div>
                    <div class="card-title">${o.vehicleName}</div>
                    
                    <div class="card-detail"><span>Customer:</span> ${o.buyerInfo.name}</div>
                    <div class="card-detail"><span>Order ID:</span> #${o.orderKey.substring(0,6).toUpperCase()}</div>
                    
                    <div class="card-price" style="color:var(--success)">
                        ₹${parseInt(o.price).toLocaleString('en-IN')}
                    </div>
                </div>
            </div>
        `;
    });
    
    if(grid.innerHTML === '') grid.innerHTML = '<p style="color:var(--text-muted); text-align:center; grid-column:1/-1;">No completed sales yet.</p>';
}

async function calculateRevenue() {
    const orders = await fetchAllOrders();
    const total = orders
        .filter(o => o.status === 'completed')
        .reduce((sum, o) => sum + parseInt(o.price || 0), 0);
    document.getElementById('stat-revenue').innerText = `₹${total.toLocaleString('en-IN')}`;
}

// Init
window.onload = () => {
    onAuthStateChanged(auth, (user) => {
        if(!user) openLoginModal();
    });
};