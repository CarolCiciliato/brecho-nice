const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;
const dataDir = fs.existsSync('/var/data') ? '/var/data' : __dirname;
const uploadsDir = path.join(dataDir, 'uploads');

if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(uploadsDir));

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, 'produto-' + uniqueSuffix + ext);
    }
});
const upload = multer({ storage });

const dbPath = path.join(dataDir, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) console.error('Erro ao conectar ao SQLite:', err.message);
    else console.log('Conectado ao banco SQLite: database.sqlite');
});

const audienceAliases = {
    'homem': 'Homem',
    'homens': 'Homem',
    'mulher': 'Mulher',
    'mulheres': 'Mulher',
    'criança': 'Criança',
    'crianças': 'Criança',
    'crianca': 'Criança',
    'criancas': 'Criança',
    'unissex': 'Unissex',
    'unix': 'Unissex',
    'sem categoria': 'Sem categoria'
};
const garmentTypes = ['Blusa', 'Camiseta', 'Calça', 'Shorts', 'Saia', 'Vestido', 'Jaqueta/Casaco', 'Acessório', 'Calçado', 'Outros'];

function normalizeAudience(value) {
    const key = String(value || '').trim().toLocaleLowerCase('pt-BR');
    return audienceAliases[key] || 'Sem categoria';
}

function normalizeGarmentType(value, legacyCategory, title) {
    const type = String(value || '').trim().toLocaleLowerCase('pt-BR');
    const match = garmentTypes.find(item => item.toLocaleLowerCase('pt-BR') === type);
    if (match) return match;
    const legacy = String(legacyCategory || '').trim().toLocaleLowerCase('pt-BR');
    if (legacy === 'acessórios' || legacy === 'acessorios') return 'Acessório';
    if (legacy === 'calçados' || legacy === 'calcados') return 'Calçado';
    const name = String(title || '').toLocaleLowerCase('pt-BR');
    if (name.includes('jaqueta') || name.includes('casaco')) return 'Jaqueta/Casaco';
    if (name.includes('camiseta')) return 'Camiseta';
    if (name.includes('blusa') || name.includes('camisa')) return 'Blusa';
    if (name.includes('calça') || name.includes('calca')) return 'Calça';
    if (name.includes('short')) return 'Shorts';
    if (name.includes('saia')) return 'Saia';
    if (name.includes('vestido')) return 'Vestido';
    return 'Outros';
}

function legacyCategoryForType(type) {
    if (type === 'Acessório') return 'Acessórios';
    if (type === 'Calçado') return 'Calçados';
    return 'Roupas';
}

function initializeDatabase(callback) {
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS admin (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT
        )`);
        db.run(`CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            price REAL NOT NULL,
            size TEXT NOT NULL,
            category TEXT NOT NULL,
            subcategory TEXT NOT NULL,
            image TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            garment_type TEXT NOT NULL DEFAULT 'Outros',
            audience TEXT NOT NULL DEFAULT 'Sem categoria'
        )`);

        db.all(`PRAGMA table_info(products)`, (err, columns) => {
            if (err) return callback(err);
            const existing = new Set(columns.map(column => column.name));
            const missing = [];
            if (!existing.has('garment_type')) {
                missing.push({
                    name: 'garment_type',
                    sql: `ALTER TABLE products ADD COLUMN garment_type TEXT NOT NULL DEFAULT 'Outros'`
                });
            }
            if (!existing.has('audience')) {
                missing.push({
                    name: 'audience',
                    sql: `ALTER TABLE products ADD COLUMN audience TEXT NOT NULL DEFAULT 'Sem categoria'`
                });
            }

            const addNextColumn = () => {
                const column = missing.shift();
                if (!column) return migrateExistingProducts();
                db.run(column.sql, err => {
                    if (err) return callback(err);
                    addNextColumn();
                });
            };

            const migrateExistingProducts = () => {
                if (missing.length === 0 && existing.has('garment_type') && existing.has('audience')) {
                    return seedIfEmpty();
                }
                db.all(`SELECT id, title, category, subcategory, garment_type, audience FROM products`, (selectErr, rows) => {
                    if (selectErr) return callback(selectErr);
                    let index = 0;
                    const updateNext = () => {
                        if (index >= rows.length) return seedIfEmpty();
                        const product = rows[index++];
                        const garmentType = existing.has('garment_type')
                            ? product.garment_type
                            : normalizeGarmentType('', product.category, product.title);
                        const audience = existing.has('audience')
                            ? product.audience
                            : normalizeAudience(product.subcategory);
                        db.run(
                            `UPDATE products SET garment_type = ?, audience = ? WHERE id = ?`,
                            [garmentType, audience, product.id],
                            updateErr => {
                                if (updateErr) return callback(updateErr);
                                updateNext();
                            }
                        );
                    };
                    updateNext();
                });
            };

            const seedIfEmpty = () => {
                db.get(`SELECT count(*) as count FROM admin`, [], (adminErr, adminRow) => {
                    if (adminErr) return callback(adminErr);
                    const seedAdmin = next => {
                        if (adminRow.count > 0) return next();
                        const hash = bcrypt.hashSync('admin123', 10);
                        db.run(`INSERT INTO admin (username, password) VALUES ('admin', ?)`, [hash], insertErr => {
                            if (insertErr) return callback(insertErr);
                            next();
                        });
                    };
                    seedAdmin(() => {
                        db.get(`SELECT count(*) as count FROM products`, [], (productsErr, productsRow) => {
                            if (productsErr) return callback(productsErr);
                            if (productsRow.count > 0) return callback(null);
                            const seedProducts = [
                                ['Jaqueta Jeans Vintage', 120.00, 'M', 'Roupas', 'Mulher', 'Jaqueta/Casaco', 'https://images.unsplash.com/photo-1544441893-675973e31985?w=500'],
                                ['Camisa Linho Masculina', 85.00, 'G', 'Roupas', 'Homem', 'Blusa', 'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?w=500'],
                                ['Bolsa de Couro Retro', 95.00, 'Único', 'Acessórios', 'Mulher', 'Acessório', 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=500'],
                                ['Bota Macboot Trilha', 140.00, '40', 'Calçados', 'Homem', 'Calçado', 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=500'],
                                ['Vestido Infantil Floral', 45.00, 'P', 'Roupas', 'Criança', 'Vestido', 'https://images.unsplash.com/photo-1622290291468-a28f7a7dc6a8?w=500']
                            ];
                            const stmt = db.prepare(`INSERT INTO products (title, price, size, category, subcategory, garment_type, audience, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
                            seedProducts.forEach(product => stmt.run(product));
                            stmt.finalize(callback);
                        });
                    });
                });
            };
            addNextColumn();
        });
    });
}

app.get('/api/products', (req, res) => {
    const conditions = [];
    const params = [];
    if (req.query.type) {
        conditions.push('garment_type = ?');
        params.push(normalizeGarmentType(req.query.type));
    }
    if (req.query.audience) {
        conditions.push('audience = ?');
        params.push(normalizeAudience(req.query.audience));
    }
    if (req.query.size) {
        conditions.push('size = ?');
        params.push(String(req.query.size));
    }
    if (req.query.search) {
        const search = `%${String(req.query.search).trim()}%`;
        conditions.push('(title LIKE ? OR CAST(id AS TEXT) LIKE ? OR garment_type LIKE ? OR audience LIKE ?)');
        params.push(search, search, search, search);
    }
    const orderBy = req.query.sort === 'price-asc'
        ? 'price ASC'
        : req.query.sort === 'price-desc' ? 'price DESC' : 'id DESC';
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    db.all(`SELECT * FROM products ${where} ORDER BY ${orderBy}`, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    db.get(`SELECT * FROM admin WHERE username = ?`, [username], (err, admin) => {
        if (err || !admin) return res.status(401).json({ error: 'Usuário ou senha incorretos' });
        const valid = bcrypt.compareSync(password, admin.password);
        if (!valid) return res.status(401).json({ error: 'Usuário ou senha incorretos' });
        res.json({ success: true, message: 'Autenticado com sucesso' });
    });
});

app.post('/api/admin/change-password', (req, res) => {
    const { currPass, newPass } = req.body;
    db.get(`SELECT * FROM admin WHERE username = 'admin'`, [], (err, admin) => {
        if (err || !admin) return res.status(400).json({ error: 'Admin não encontrado' });
        const valid = bcrypt.compareSync(currPass, admin.password);
        if (!valid) return res.status(400).json({ error: 'Senha atual incorreta' });
        const newHash = bcrypt.hashSync(newPass, 10);
        db.run(`UPDATE admin SET password = ? WHERE username = 'admin'`, [newHash], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, message: 'Senha alterada com sucesso!' });
        });
    });
});

app.post('/api/products', upload.single('imageFile'), (req, res) => {
    const { title, price, size, imageUrl } = req.body;
    const garmentType = normalizeGarmentType(req.body.garmentType || req.body.type, req.body.category, title);
    const audience = normalizeAudience(req.body.audience || req.body.subcategory);
    const category = legacyCategoryForType(garmentType);
    const subcategory = audience;
    let imagePath = imageUrl;
    if (req.file) imagePath = '/uploads/' + req.file.filename;
    if (!imagePath) imagePath = 'https://via.placeholder.com/400';

    const sql = `INSERT INTO products (title, price, size, category, subcategory, garment_type, audience, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    db.run(sql, [title, price, size, category, subcategory, garmentType, audience, imagePath], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, id: this.lastID, image: imagePath });
    });
});

app.put('/api/products/:id', upload.single('imageFile'), (req, res) => {
    const { id } = req.params;
    const { title, price, size, imageUrl } = req.body;
    const garmentType = normalizeGarmentType(req.body.garmentType || req.body.type, req.body.category, title);
    const audience = normalizeAudience(req.body.audience || req.body.subcategory);
    const category = legacyCategoryForType(garmentType);
    const subcategory = audience;

    db.get(`SELECT image FROM products WHERE id = ?`, [id], (err, prod) => {
        if (err || !prod) return res.status(404).json({ error: 'Produto não encontrado' });
        let imagePath = prod.image;
        if (req.file) imagePath = '/uploads/' + req.file.filename;
        else if (imageUrl) imagePath = imageUrl;

        const sql = `UPDATE products SET title = ?, price = ?, size = ?, category = ?, subcategory = ?, garment_type = ?, audience = ?, image = ? WHERE id = ?`;
        db.run(sql, [title, price, size, category, subcategory, garmentType, audience, imagePath, id], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        });
    });
});

app.delete('/api/products/:id', (req, res) => {
    const { id } = req.params;
    db.run(`DELETE FROM products WHERE id = ?`, [id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
    });
});

initializeDatabase(err => {
    if (err) {
        console.error('Erro ao inicializar/migrar o banco SQLite:', err.message);
        process.exitCode = 1;
        return;
    }
    app.listen(PORT, () => {
        console.log(`================================================`);
        console.log(`   BRECHÓ NICE - Servidor Rodando na porta ${PORT} `);
        console.log(`   Acesse no navegador: http://localhost:${PORT}`);
        console.log(`================================================`);
    });
});
