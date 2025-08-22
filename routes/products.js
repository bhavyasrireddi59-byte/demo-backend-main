const express = require('express');
const router = express.Router();
const { Client } = require('pg'); // PostgreSQL Client
const { imageUpload, uploadToCloudinary } = require('../utils/upload');

// Initialize PostgreSQL client
const client = new Client({
  connectionString: process.env.DATABASE_URL,
});
// Connect to PostgreSQL
client.connect()
  .then(() => console.log('Connected to PostgreSQL'))
  .catch(err => console.error('Connection error', err.stack));

// Helper function to capitalize first letter
function capitalize(str) {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// Get products
router.get('/', async (req, res) => {
  try {
    const { brand, product_type, model_name, search } = req.query;
    const filter = [];

    // Add filter conditions dynamically
    if (brand) filter.push(`brand ILIKE '%${brand}%'`);
    if (product_type) filter.push(`product_type ILIKE '%${product_type}%'`);
    if (model_name) filter.push(`model_name ILIKE '%${model_name}%'`);

    if (search) {
      const cap = capitalize(search);
      filter.push(
        `(
          brand ILIKE '%${search}%' OR
          product_type ILIKE '%${search}%' OR
          model_name ILIKE '%${search}%' OR
          brand ILIKE '%${cap}%' OR
          product_type ILIKE '%${cap}%' OR
          model_name ILIKE '%${cap}%'
        )`
      );
    }

    // Construct the SQL query with dynamic filters
    let query = 'SELECT * FROM products';
    if (filter.length > 0) {
      query += ` WHERE ${filter.join(' AND ')}`;
    }

    // Execute the query
    const result = await client.query(query);

    // Return the result as JSON
    return res.status(200).json(result.rows);
  } catch (err) {
    console.error('🚨 Products Fetch Error:', err);
    return res.status(500).json({
      error: 'Failed to fetch products',
      details: err.message,
    });
  }
});


// Add product (image upload)
router.post('/', imageUpload, async (req, res) => {
  try {
    const { brand, model_name, product_type } = req.body;
    const file = req.file;

    // Check if required fields are provided
    if (!brand || !model_name || !product_type || !file) {
      return res.status(400).json({
        error: 'brand, model_name, product_type, and image file are all needed',
      });
    }

    // Upload the image to Cloudinary
    const { secure_url: image_url } = await uploadToCloudinary(
      file.buffer,
      file.originalname,
      file.mimetype,
      `products/${brand}`
    );

    // Save the product info in PostgreSQL
    const query = 'INSERT INTO products(brand, model_name, product_type, image_url) VALUES($1, $2, $3, $4) RETURNING *';
    const values = [brand, model_name, product_type, image_url];

    const result = await client.query(query, values);

    // Returning newly inserted product
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('🚨 Product Upload Error:', err);
    return res.status(500).json({
      error: 'Failed to add product',
      details: err.message,
    });
  }
});

// Delete product
router.delete('/:id', async (req, res) => {
  try {
    const productId = req.params.id;

    // Delete product from PostgreSQL
    const query = 'DELETE FROM products WHERE id = $1 RETURNING *';
    const result = await client.query(query, [productId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Product not found',
      });
    }

    return res.status(204).send();  // No content response after successful deletion
  } catch (err) {
    console.error('Failed to delete product:', err);
    res.status(500).json({
      error: 'Failed to delete product',
      details: err.message,
    });
  }
});

module.exports = router;
