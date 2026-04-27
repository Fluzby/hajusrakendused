const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const fetch = global.fetch || require('node-fetch');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const dataPath = path.join(__dirname, 'data');
const weatherCache = new Map();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function readJson(fileName) {
  const filePath = path.join(dataPath, fileName);
  const text = await fs.readFile(filePath, 'utf8');
  return JSON.parse(text || '[]');
}

async function writeJson(fileName, data) {
  const filePath = path.join(dataPath, fileName);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

app.get('/api/products', async (req, res) => {
  const products = await readJson('products.json');
  res.json(products);
});

app.get('/api/markers', async (req, res) => {
  const markers = await readJson('markers.json');
  res.json(markers);
});

app.post('/api/markers', async (req, res) => {
  const markers = await readJson('markers.json');
  const marker = {
    id: newId(),
    name: req.body.name || 'Untitled marker',
    description: req.body.description || '',
    latitude: Number(req.body.latitude),
    longitude: Number(req.body.longitude),
    added: new Date().toISOString(),
    edited: new Date().toISOString()
  };
  markers.push(marker);
  await writeJson('markers.json', markers);
  res.json(marker);
});

app.put('/api/markers/:id', async (req, res) => {
  const markers = await readJson('markers.json');
  const marker = markers.find((m) => m.id === req.params.id);
  if (!marker) {
    return res.status(404).json({ error: 'Marker not found' });
  }
  marker.name = req.body.name ?? marker.name;
  marker.description = req.body.description ?? marker.description;
  marker.latitude = Number(req.body.latitude ?? marker.latitude);
  marker.longitude = Number(req.body.longitude ?? marker.longitude);
  marker.edited = new Date().toISOString();
  await writeJson('markers.json', markers);
  res.json(marker);
});

app.delete('/api/markers/:id', async (req, res) => {
  const markers = await readJson('markers.json');
  const filtered = markers.filter((m) => m.id !== req.params.id);
  await writeJson('markers.json', filtered);
  res.json({ deleted: req.params.id });
});

app.get('/api/posts', async (req, res) => {
  let posts = await readJson('posts.json');
  const { search = '', limit, sort = 'created_at' } = req.query;
  if (search) {
    const q = search.toLowerCase();
    posts = posts.filter((post) => post.title.toLowerCase().includes(q) || post.description.toLowerCase().includes(q));
  }
  if (sort === 'title') {
    posts = posts.sort((a, b) => a.title.localeCompare(b.title));
  } else {
    posts = posts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (limit) {
    posts = posts.slice(0, Number(limit));
  }
  res.json(posts);
});

app.post('/api/posts', async (req, res) => {
  const posts = await readJson('posts.json');
  const post = {
    id: newId(),
    title: req.body.title || 'Untitled',
    description: req.body.description || '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  posts.push(post);
  await writeJson('posts.json', posts);
  res.json(post);
});

app.put('/api/posts/:id', async (req, res) => {
  const posts = await readJson('posts.json');
  const post = posts.find((item) => item.id === req.params.id);
  if (!post) {
    return res.status(404).json({ error: 'Post not found' });
  }
  post.title = req.body.title ?? post.title;
  post.description = req.body.description ?? post.description;
  post.updated_at = new Date().toISOString();
  await writeJson('posts.json', posts);
  res.json(post);
});

app.delete('/api/posts/:id', async (req, res) => {
  const posts = await readJson('posts.json');
  const filtered = posts.filter((item) => item.id !== req.params.id);
  await writeJson('posts.json', filtered);
  res.json({ deleted: req.params.id });
});

app.get('/api/comments', async (req, res) => {
  let comments = await readJson('comments.json');
  if (req.query.postId) {
    comments = comments.filter((comment) => comment.postId === req.query.postId);
  }
  res.json(comments);
});

app.post('/api/comments', async (req, res) => {
  const comments = await readJson('comments.json');
  const comment = {
    id: newId(),
    postId: req.body.postId,
    author: req.body.author || 'Anonymous',
    text: req.body.text || '',
    created_at: new Date().toISOString()
  };
  comments.push(comment);
  await writeJson('comments.json', comments);
  res.json(comment);
});

app.delete('/api/comments/:id', async (req, res) => {
  const comments = await readJson('comments.json');
  const filtered = comments.filter((comment) => comment.id !== req.params.id);
  await writeJson('comments.json', filtered);
  res.json({ deleted: req.params.id });
});

app.get('/api/favorites', async (req, res) => {
  let items = await readJson('favorites.json');
  const { search = '', limit, sort = 'title' } = req.query;
  if (search) {
    const q = search.toLowerCase();
    items = items.filter((item) => item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q));
  }
  if (sort === 'year') {
    items = items.sort((a, b) => (a.publication_year || 0) - (b.publication_year || 0));
  } else {
    items = items.sort((a, b) => a.title.localeCompare(b.title));
  }
  if (limit) {
    items = items.slice(0, Number(limit));
  }
  res.json(items);
});

app.post('/api/favorites', async (req, res) => {
  const items = await readJson('favorites.json');
  const item = {
    id: newId(),
    title: req.body.title || 'Untitled',
    image: req.body.image || '',
    description: req.body.description || '',
    author: req.body.author || '',
    publication_year: Number(req.body.publication_year || 0),
    created_at: new Date().toISOString()
  };
  items.push(item);
  await writeJson('favorites.json', items);
  res.json(item);
});

app.post('/api/orders', async (req, res) => {
  const orders = await readJson('orders.json');
  const order = {
    id: newId(),
    created_at: new Date().toISOString(),
    customer: {
      firstName: req.body.firstName,
      lastName: req.body.lastName,
      email: req.body.email,
      phone: req.body.phone
    },
    paymentMethod: req.body.paymentMethod,
    status: req.body.status,
    items: req.body.items || [],
    total: req.body.total || 0
  };
  orders.push(order);
  await writeJson('orders.json', orders);
  res.json(order);
});

app.get('/api/weather', async (req, res) => {
  const city = req.query.city;
  const key = process.env.OPENWEATHER_API_KEY;
  if (!city) {
    return res.status(400).json({ error: 'City is required' });
  }
  if (!key) {
    return res.status(500).json({ error: 'OPENWEATHER_API_KEY not configured on server' });
  }
  const cacheKey = city.toLowerCase();
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < 15 * 60 * 1000) {
    return res.json(cached.data);
  }
  try {
    const response = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=metric&appid=${key}`);
    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json(data);
    }
    weatherCache.set(cacheKey, { fetchedAt: Date.now(), data });
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
