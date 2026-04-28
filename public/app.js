const config = window.APP_CONFIG || {};
const weatherCacheKey = 'weather-cache-v1';
const cartStorageKey = 'shop-cart-v1';
const authStorageKey = 'current-user-v1';
const defaultAdmin = { email: 'admin@site.com', password: 'admin123', name: 'Admin' };

const state = {
  currentUser: null,
  cats: [],
  cart: [],
  products: [],
  movies: [],
  markers: [],
  posts: [],
  comments: [],
  favorites: []
};

function el(id) {
  return document.getElementById(id);
}

function showStatus(id, message, type = 'success', hideAfter = 6000) {
  const node = el(id);
  if (!node) return;
  node.textContent = message;
  node.className = `status ${type}`;
  node.hidden = false;
  if (hideAfter) {
    setTimeout(() => {
      node.hidden = true;
    }, hideAfter);
  }
}

function getCurrentUser() {
  const saved = localStorage.getItem(authStorageKey);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch (error) {
      return null;
    }
  }
  return null;
}

function saveCurrentUser(user) {
  if (!user) {
    localStorage.removeItem(authStorageKey);
    state.currentUser = null;
    return;
  }
  state.currentUser = user;
  localStorage.setItem(authStorageKey, JSON.stringify(user));
}

function isAdmin() {
  return state.currentUser?.email === defaultAdmin.email;
}

function updateAuthUI() {
  const userStatus = el('user-status');
  const logout = el('button-logout');
  const loginButton = el('button-login');
  const registerButton = el('button-register');
  if (state.currentUser) {
    userStatus.textContent = `Oled sisse logitud: ${state.currentUser.email}`;
    userStatus.className = 'status success';
    userStatus.hidden = false;
    logout.hidden = false;
    loginButton.hidden = true;
    registerButton.hidden = true;
  } else {
    userStatus.hidden = true;
    logout.hidden = true;
    loginButton.hidden = false;
    registerButton.hidden = false;
  }
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options);
  const contentType = res.headers.get('content-type') || '';
  const rawBody = await res.text();
  let data = {};
  if (rawBody) {
    try {
      data = JSON.parse(rawBody);
    } catch (error) {
      if (contentType.includes('text/html') || rawBody.trim().startsWith('<!DOCTYPE')) {
        throw new Error(`API route "${url}" returned HTML instead of JSON. Ensure server is running and restart it after backend changes.`);
      }
      throw new Error(`API route "${url}" did not return valid JSON.`);
    }
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

function loadCart() {
  const saved = localStorage.getItem(cartStorageKey);
  state.cart = saved ? JSON.parse(saved) : [];
}

function saveCart() {
  localStorage.setItem(cartStorageKey, JSON.stringify(state.cart));
}

function formatCurrency(value) {
  return `${value.toFixed(2)} €`;
}

async function initWeather() {
  el('weather-search').addEventListener('click', async () => {
    const city = el('weather-city').value.trim();
    if (!city) {
      showStatus('weather-status', 'Sisesta linn või linn, riik.', 'warning');
      return;
    }
    try {
      const data = await getWeather(city);
      renderWeather(data);
    } catch (error) {
      showStatus('weather-status', error.message, 'error');
    }
  });
}

function getWeatherCache() {
  try {
    return JSON.parse(localStorage.getItem(weatherCacheKey) || '{}');
  } catch {
    return {};
  }
}

function setWeatherCache(city, data) {
  const cache = getWeatherCache();
  cache[city.toLowerCase()] = { when: Date.now(), data };
  localStorage.setItem(weatherCacheKey, JSON.stringify(cache));
}

async function getWeather(city) {
  const cache = getWeatherCache();
  const key = city.toLowerCase();
  const cached = cache[key];
  if (cached && Date.now() - cached.when < 15 * 60 * 1000) {
    return cached.data;
  }
  if (config.useServerWeatherProxy) {
    const data = await fetchJson(`/api/weather?city=${encodeURIComponent(city)}`);
    setWeatherCache(city, data);
    return data;
  }
  if (!config.weatherApiKey) {
    throw new Error('Lisa `weatherApiKey` faili `public/config.js` või lülita serveri proxy `useServerWeatherProxy` sisse.');
  }
  const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=metric&appid=${config.weatherApiKey}`);
  const results = await response.json();
  if (!response.ok) {
    throw new Error(results.message || 'Ilmapäring ebaõnnestus');
  }
  setWeatherCache(city, results);
  return results;
}

function renderWeather(data) {
  const resultSection = el('weather-result');
  el('weather-title').textContent = `${data.name}, ${data.sys?.country || ''}`;
  el('weather-desc').textContent = data.weather?.[0]?.description || 'Puudub kirjeldus';
  el('weather-temp').textContent = data.main?.temp?.toFixed(1) || '-';
  el('weather-wind').textContent = data.wind?.speed || '-';
  const icon = data.weather?.[0]?.icon;
  if (icon) {
    el('weather-icon').src = `https://openweathermap.org/img/wn/${icon}@2x.png`;
    el('weather-icon').alt = data.weather?.[0]?.description || 'ilmapilt';
  } else {
    el('weather-icon').src = '';
    el('weather-icon').alt = '';
  }
  resultSection.hidden = false;
}

async function initCats() {
  const fetchButton = el('cat-fetch');
  if (!fetchButton) return;
  await populateCatBreeds();
  fetchButton.addEventListener('click', async () => {
    await loadCats();
  });
  await loadCats();
}

async function populateCatBreeds() {
  const select = el('cat-breed-filter');
  if (!select) return;
  const breeds = await fetchJson('/api/cats/breeds');
  select.innerHTML = `
    <option value="">Kõik tõud</option>
    ${breeds.map((breed) => `<option value="${breed.id}">${breed.name}</option>`).join('')}
  `;
}

async function loadCats() {
  const search = el('cat-search')?.value.trim() || '';
  const breed = el('cat-breed-filter')?.value || '';
  const limit = el('cat-limit')?.value || '6';
  const query = new URLSearchParams({
    ...(search ? { q: search } : {}),
    ...(breed ? { breed } : {}),
    ...(limit ? { limit } : {})
  });

  try {
    const response = await fetchJson(`/api/cats/search?${query.toString()}`);
    state.cats = response.data || [];
    renderCats(response.count || state.cats.length);
    showStatus('cat-status', 'Kassid laetud edukalt.', 'success');
  } catch (error) {
    showStatus('cat-status', error.message, 'error');
  }
}

function renderCats(count) {
  const meta = el('cat-meta');
  const container = el('cat-grid');
  meta.innerHTML = `<p><strong>Näitan:</strong> ${count} kassi</p>`;
  if (!state.cats.length) {
    container.innerHTML = '<p>Selliste filtritega kasse ei leitud.</p>';
    return;
  }
  container.innerHTML = state.cats.map((cat) => `
    <article class="card cat-card">
      ${cat.image ? `<img src="${cat.image}" alt="${cat.name} kassi pilt" />` : ''}
      <div>
        <h3>${cat.name}</h3>
        <p>${cat.description || 'Kirjeldus puudub.'}</p>
        <p><strong>Temperament:</strong> ${cat.temperament || 'Puudub'}</p>
        <p><strong>Päritolu:</strong> ${cat.origin || 'Puudub'}</p>
        <p><strong>Eluiga:</strong> ${cat.life_span || 'Puudub'} aastat</p>
      </div>
    </article>
  `).join('');
}

async function loadMovies() {
  try {
    const response = await fetchJson('/api/movies');
    state.movies = response.data || [];
    populateMovieGenres();
    setupMovieFilters();
    renderMovies();
  } catch (error) {
    showStatus('movies-status', error.message, 'error', 10000);
  }
}

function populateMovieGenres() {
  const genreSelect = el('movie-genre');
  if (!genreSelect) return;
  const genres = [...new Set(state.movies.map((movie) => movie.genre).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  genreSelect.innerHTML = `
    <option value="">Kõik žanrid</option>
    ${genres.map((genre) => `<option value="${genre}">${genre}</option>`).join('')}
  `;
}

function getFilteredMovies() {
  const search = el('movie-search')?.value.trim().toLowerCase() || '';
  const genre = el('movie-genre')?.value || '';
  const minYear = Number(el('movie-year')?.value || 0);

  return state.movies.filter((movie) => {
    const matchesSearch = !search
      || movie.title.toLowerCase().includes(search)
      || movie.director.toLowerCase().includes(search);
    const matchesGenre = !genre || movie.genre === genre;
    const matchesYear = !minYear || Number(movie.release_year) >= minYear;
    return matchesSearch && matchesGenre && matchesYear;
  });
}

function renderMovies() {
  const meta = el('movies-meta');
  const container = el('movies-grid');
  const movies = getFilteredMovies();
  meta.innerHTML = `<p><strong>Näitan:</strong> ${movies.length} / ${state.movies.length}</p>`;
  if (!movies.length) {
    container.innerHTML = '<p>Filme ei leitud.</p>';
    return;
  }
  container.innerHTML = movies.map((movie) => `
    <article class="card movie-card">
      <img src="${movie.image}" alt="${movie.title}" />
      <div>
        <h3>${movie.title}</h3>
        <p>${movie.description}</p>
        <p><strong>Lavastaja:</strong> ${movie.director}</p>
        <p><strong>Žanr:</strong> ${movie.genre}</p>
        <p><strong>Aasta:</strong> ${movie.release_year}</p>
        <p><strong>Hinne:</strong> ${movie.rating}</p>
      </div>
    </article>
  `).join('');
}

function setupMovieFilters() {
  const search = el('movie-search');
  const genre = el('movie-genre');
  const year = el('movie-year');
  if (!search || !genre || !year) return;

  if (search.dataset.bound === 'true') return;

  const rerender = () => renderMovies();
  search.addEventListener('input', rerender);
  genre.addEventListener('change', rerender);
  year.addEventListener('input', rerender);
  search.dataset.bound = 'true';
}

let map;
const mapMarkers = {};

async function initMap() {
  map = L.map('map-container').setView([59.437, 24.7535], 7);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  map.on('click', async (event) => {
    const name = prompt('Sisesta märgendi nimi:');
    if (!name) return;
    const description = prompt('Sisesta kirjeldus:') || '';
    try {
      const marker = await fetchJson('/api/markers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, latitude: event.latlng.lat, longitude: event.latlng.lng })
      });
      await loadMarkers();
      showStatus('weather-status', 'Marker lisatud kaardile.', 'success');
    } catch (error) {
      showStatus('weather-status', error.message, 'error');
    }
  });
  await loadMarkers();
}

async function loadMarkers() {
  state.markers = await fetchJson('/api/markers');
  if (!map) return;
  Object.values(mapMarkers).forEach((marker) => marker.remove());
  state.markers.forEach((item) => {
    const marker = L.marker([item.latitude, item.longitude]).addTo(map).bindPopup(`<strong>${item.name}</strong><br>${item.description}`);
    mapMarkers[item.id] = marker;
  });
  renderMarkers();
}

function renderMarkers() {
  const container = el('marker-list');
  if (!state.markers.length) {
    container.innerHTML = '<p>Puuduvad markerid. Klõpsa kaardil uue lisamiseks.</p>';
    return;
  }
  container.innerHTML = state.markers.map((marker) => `
    <div class="card">
      <h4>${marker.name}</h4>
      <p>${marker.description}</p>
      <p><strong>Asukoht:</strong> ${marker.latitude.toFixed(4)}, ${marker.longitude.toFixed(4)}</p>
      <button class="small-button" data-action="edit-marker" data-id="${marker.id}">Muuda</button>
      <button class="small-button" data-action="delete-marker" data-id="${marker.id}">Kustuta</button>
    </div>
  `).join('');
}

async function handleMarkerAction(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;
  if (action === 'edit-marker') {
    const marker = state.markers.find((item) => item.id === id);
    if (!marker) return;
    const name = prompt('Uus nimi:', marker.name);
    const description = prompt('Uus kirjeldus:', marker.description);
    if (!name) return;
    await fetchJson(`/api/markers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, latitude: marker.latitude, longitude: marker.longitude })
    });
    await loadMarkers();
  } else if (action === 'delete-marker') {
    if (!confirm('Kas oled kindel, et soovid markerit kustutada?')) return;
    await fetchJson(`/api/markers/${id}`, { method: 'DELETE' });
    await loadMarkers();
  }
}

async function loadProducts() {
  state.products = await fetchJson('/api/products');
  renderProducts();
}

function renderProducts() {
  const container = el('product-grid');
  container.innerHTML = state.products.map((product) => `
    <article class="card product-card">
      <img src="${product.image}" alt="${product.name}" />
      <div>
        <h3>${product.name}</h3>
        <p>${product.description}</p>
        <p class="price">${formatCurrency(product.price)}</p>
        <button data-action="add-product" data-id="${product.id}">Lisa ostukorvi</button>
      </div>
    </article>
  `).join('');
}

function renderCart() {
  const container = el('cart-list');
  if (!state.cart.length) {
    container.innerHTML = '<p>Ostukorv on tühi.</p>';
    return;
  }
  const total = state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  container.innerHTML = `
    <div class="card">
      ${state.cart.map((item) => `
        <div style="margin-bottom: 1rem;">
          <strong>${item.name}</strong>
          <p>${formatCurrency(item.price)} × <input type="number" min="1" value="${item.quantity}" data-action="update-quantity" data-id="${item.id}" style="width: 4rem;" /></p>
          <button class="small-button" data-action="remove-product" data-id="${item.id}">Eemalda</button>
        </div>
      `).join('')}
      <p><strong>Kokku:</strong> ${formatCurrency(total)}</p>
    </div>
  `;
}

function addProductToCart(id) {
  const product = state.products.find((item) => item.id === id);
  if (!product) return;
  const existing = state.cart.find((item) => item.id === id);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({ ...product, quantity: 1 });
  }
  saveCart();
  renderCart();
  showStatus('checkout-status', `${product.name} lisatud ostukorvi.`, 'success');
}

function updateCartQuantity(id, quantity) {
  const item = state.cart.find((entry) => entry.id === id);
  if (!item) return;
  item.quantity = Math.max(1, Number(quantity));
  saveCart();
  renderCart();
}

function removeCartItem(id) {
  state.cart = state.cart.filter((item) => item.id !== id);
  saveCart();
  renderCart();
}

async function handleCartAction(event) {
  const button = event.target.closest('button');
  if (button) {
    const action = button.dataset.action;
    const id = button.dataset.id;
    if (action === 'add-product') {
      addProductToCart(id);
    } else if (action === 'remove-product') {
      removeCartItem(id);
    }
    return;
  }
  const input = event.target.closest('input[data-action="update-quantity"]');
  if (input) {
    updateCartQuantity(input.dataset.id, input.value);
  }
}

async function checkoutOrder() {
  if (!state.cart.length) {
    showStatus('checkout-status', 'Ostukorv on tühi.', 'warning');
    return;
  }
  const firstName = el('checkout-firstname').value.trim();
  const lastName = el('checkout-lastname').value.trim();
  const email = el('checkout-email').value.trim();
  const phone = el('checkout-phone').value.trim();
  if (!firstName || !lastName || !email) {
    showStatus('checkout-status', 'Täida tellija andmed.', 'warning');
    return;
  }
  try {
    const data = await fetchJson('/api/checkout/stripe-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName,
        lastName,
        email,
        phone,
        items: state.cart
      })
    });
    if (!data.url) {
      throw new Error('Stripe Checkout URL puudub vastusest.');
    }
    window.location.href = data.url;
  } catch (error) {
    showStatus('checkout-status', error.message, 'error');
  }
}

async function handleCheckoutReturn() {
  const params = new URLSearchParams(window.location.search);
  const checkoutState = params.get('checkout');
  const sessionId = params.get('session_id');

  if (checkoutState === 'success' && sessionId) {
    try {
      await fetchJson(`/api/orders/confirm?session_id=${encodeURIComponent(sessionId)}`);
      state.cart = [];
      saveCart();
      renderCart();
      showStatus('checkout-status', 'Stripe makse õnnestus. Tellimus salvestati tasutuna.', 'success', 10000);
    } catch (error) {
      showStatus('checkout-status', error.message, 'error', 10000);
    }
    window.history.replaceState({}, document.title, window.location.pathname);
    return;
  }

  if (checkoutState === 'cancel') {
    showStatus('checkout-status', 'Stripe makse katkestati.', 'warning', 10000);
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

async function loadPosts() {
  state.posts = await fetchJson('/api/posts');
  state.comments = await fetchJson('/api/comments');
  renderPosts();
}

function renderPosts() {
  const container = el('post-list');
  if (!state.posts.length) {
    container.innerHTML = '<p>Ühtegi postitust pole veel lisatud.</p>';
    return;
  }
  container.innerHTML = state.posts.map((post) => {
    const postComments = state.comments.filter((comment) => comment.postId === post.id);
    return `
      <article class="card">
        <h3>${post.title}</h3>
        <p>${post.description}</p>
        <p><small>Lisatud: ${new Date(post.created_at).toLocaleString()}</small></p>
        <button class="small-button" data-action="edit-post" data-id="${post.id}">Muuda postitust</button>
        <button class="small-button" data-action="delete-post" data-id="${post.id}">Kustuta postitus</button>
        <div style="margin-top: 1rem;">
          <h4>Kommentaarid (${postComments.length})</h4>
          ${postComments.map((comment) => `
            <div style="margin-bottom: 0.75rem; padding: 0.75rem; border: 1px solid #e2e8f0; border-radius: 14px;">
              <strong>${comment.author}</strong> <small>${new Date(comment.created_at).toLocaleString()}</small>
              <p>${comment.text}</p>
              ${isAdmin() ? `<button class="small-button" data-action="delete-comment" data-id="${comment.id}">Kustuta kommentaar</button>` : ''}
            </div>
          `).join('')}
          <div class="input-group">
            <textarea rows="2" id="comment-input-${post.id}" placeholder="Lisa kommentaar..."></textarea>
            <button class="small-button" data-action="add-comment" data-id="${post.id}">Saada kommentaar</button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

async function handlePostActions(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;
  if (action === 'edit-post') {
    if (!state.currentUser) {
      showStatus('blog-form-info', 'Pead olema sisse logitud, et postitust muuta.', 'warning');
      return;
    }
    const post = state.posts.find((item) => item.id === id);
    if (!post) return;
    el('post-title').value = post.title;
    el('post-description').value = post.description;
    el('button-post-save').dataset.editId = id;
    showStatus('blog-form-info', 'Muuda postitust ja salvesta.', 'success');
    return;
  }
  if (action === 'delete-post') {
    if (!state.currentUser) {
      showStatus('blog-form-info', 'Pead olema sisse logitud, et postitust kustutada.', 'warning');
      return;
    }
    if (!confirm('Kas soovid postituse kustutada?')) return;
    await fetchJson(`/api/posts/${id}`, { method: 'DELETE' });
    await loadPosts();
    showStatus('blog-form-info', 'Postitus kustutatud.', 'success');
    return;
  }
  if (action === 'add-comment') {
    const text = el(`comment-input-${id}`).value.trim();
    if (!state.currentUser) {
      showStatus('blog-form-info', 'Pead olema sisse logitud, et kommentaari lisada.', 'warning');
      return;
    }
    if (!text) {
      showStatus('blog-form-info', 'Kirjuta kommentaar.', 'warning');
      return;
    }
    await fetchJson('/api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ postId: id, author: state.currentUser.email, text })
    });
    el(`comment-input-${id}`).value = '';
    await loadPosts();
    showStatus('blog-form-info', 'Kommentaar lisatud.', 'success');
    return;
  }
  if (action === 'delete-comment') {
    if (!isAdmin()) {
      showStatus('blog-form-info', 'Ainult administraator saab kommentaari kustutada.', 'warning');
      return;
    }
    if (!confirm('Kustuta kommentaar?')) return;
    await fetchJson(`/api/comments/${id}`, { method: 'DELETE' });
    await loadPosts();
    showStatus('blog-form-info', 'Kommentaar kustutatud.', 'success');
  }
}

async function savePost() {
  if (!state.currentUser) {
    showStatus('blog-form-info', 'Pead olema sisse logitud, et postitust luua.', 'warning');
    return;
  }
  const title = el('post-title').value.trim();
  const description = el('post-description').value.trim();
  if (!title || !description) {
    showStatus('blog-form-info', 'Pealkiri ja kirjeldus on kohustuslikud.', 'warning');
    return;
  }
  const editId = el('button-post-save').dataset.editId;
  if (editId) {
    await fetchJson(`/api/posts/${editId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description })
    });
    delete el('button-post-save').dataset.editId;
    showStatus('blog-form-info', 'Postitus uuendatud.', 'success');
  } else {
    await fetchJson('/api/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description })
    });
    showStatus('blog-form-info', 'Postitus lisatud.', 'success');
  }
  el('post-title').value = '';
  el('post-description').value = '';
  await loadPosts();
}

function ensureDefaultUser() {
  const users = JSON.parse(localStorage.getItem('users-v1') || '[]');
  const adminExists = users.some((item) => item.email === defaultAdmin.email);
  if (!adminExists) {
    users.push(defaultAdmin);
    localStorage.setItem('users-v1', JSON.stringify(users));
  }
}

function registerUser() {
  const email = el('user-email').value.trim();
  const password = el('user-password').value.trim();
  if (!email || !password) {
    showStatus('user-status', 'Sisesta e-mail ja parool.', 'warning');
    return;
  }
  const users = JSON.parse(localStorage.getItem('users-v1') || '[]');
  if (users.some((user) => user.email === email)) {
    showStatus('user-status', 'Kasutaja juba olemas.', 'error');
    return;
  }
  users.push({ email, password, name: email.split('@')[0] });
  localStorage.setItem('users-v1', JSON.stringify(users));
  saveCurrentUser({ email, name: email.split('@')[0] });
  updateAuthUI();
  showStatus('user-status', 'Registreerimine õnnestus.', 'success');
}

function loginUser() {
  const email = el('user-email').value.trim();
  const password = el('user-password').value.trim();
  const users = JSON.parse(localStorage.getItem('users-v1') || '[]');
  const user = users.find((item) => item.email === email && item.password === password);
  if (!user) {
    showStatus('user-status', 'Vale e-mail või parool.', 'error');
    return;
  }
  saveCurrentUser({ email: user.email, name: user.name });
  updateAuthUI();
  showStatus('user-status', 'Sisselogimine õnnestus.', 'success');
}

function logoutUser() {
  saveCurrentUser(null);
  updateAuthUI();
  showStatus('user-status', 'Logisid välja.', 'success');
}

async function initFavorites() {
  el('favorite-save').addEventListener('click', async () => {
    const title = el('favorite-title').value.trim();
    const image = el('favorite-image').value.trim();
    const description = el('favorite-description').value.trim();
    const author = el('favorite-author').value.trim();
    const year = Number(el('favorite-year').value.trim());
    if (!title || !description) {
      showStatus('favorite-status', 'Täida vähemalt pealkiri ja kirjeldus.', 'warning');
      return;
    }
    try {
      await fetchJson('/api/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, image, description, author, publication_year: year })
      });
      el('favorite-title').value = '';
      el('favorite-image').value = '';
      el('favorite-description').value = '';
      el('favorite-author').value = '';
      el('favorite-year').value = '';
      showStatus('favorite-status', 'Teema salvestatud.', 'success');
      await refreshFavorites();
    } catch (error) {
      showStatus('favorite-status', error.message, 'error');
    }
  });

  el('favorite-refresh').addEventListener('click', refreshFavorites);
  await refreshFavorites();
}

async function refreshFavorites() {
  const search = el('favorite-search').value.trim();
  const sort = el('favorite-sort').value;
  const limit = Number(el('favorite-limit').value.trim()) || undefined;
  const query = new URLSearchParams({
    search,
    sort,
    ...(limit ? { limit } : {})
  });
  const data = await fetchJson(`/api/favorites?${query.toString()}`);
  el('favorite-json').textContent = JSON.stringify(data, null, 2);
}

function setupEventDelegation() {
  document.body.addEventListener('click', (event) => {
    const target = event.target;
    if (target.matches('button[data-action="add-product"]') || target.matches('button[data-action="remove-product"]')) {
      event.preventDefault();
      handleCartAction(event);
    }
    if (target.closest('[data-action="edit-marker"], [data-action="delete-marker"]')) {
      event.preventDefault();
      handleMarkerAction(event);
    }
    if (target.closest('[data-action="edit-post"], [data-action="delete-post"], [data-action="add-comment"], [data-action="delete-comment"]')) {
      event.preventDefault();
      handlePostActions(event);
    }
  });
  document.body.addEventListener('input', (event) => {
    if (event.target.matches('input[data-action="update-quantity"]')) {
      handleCartAction(event);
    }
  });
}

async function bootstrap() {
  ensureDefaultUser();
  state.currentUser = getCurrentUser();
  updateAuthUI();
  loadCart();
  renderCart();
  await handleCheckoutReturn();
  await initWeather();
  await initCats();
  await loadMovies();
  await initMap();
  await loadProducts();
  await loadPosts();
  await initFavorites();
  setupEventDelegation();
  el('button-register').addEventListener('click', registerUser);
  el('button-login').addEventListener('click', loginUser);
  el('button-logout').addEventListener('click', logoutUser);
  el('button-post-save').addEventListener('click', savePost);
  el('checkout-pay').addEventListener('click', checkoutOrder);
  const header = document.querySelector('header');
  if (header) {
    window.addEventListener('scroll', () => {
      header.style.boxShadow = window.scrollY > 0 ? '0 18px 50px rgba(15, 23, 42, 0.1)' : 'none';
    });
  }
}

bootstrap().catch((error) => {
  console.error(error);
  showStatus('weather-status', 'Ava arendaja konsool ja kontrolli vigade üksikasju.', 'error', 10000);
});
