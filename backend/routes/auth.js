const express = require("express");
const router = express.Router();
const supabase = require("../lib/supabase");

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email y contraseña son requeridos" });
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return res.status(401).json({ error: "Credenciales incorrectas" });
  }

  res.json({
    token: data.session.access_token,
    usuario: {
      id: data.user.id,
      email: data.user.email,
      nombre: data.user.user_metadata?.nombre || "",
      rol: data.user.user_metadata?.rol || "trabajador",
    },
  });
});

// POST /api/auth/registro (solo admins deben usar esto)
router.post("/registro", async (req, res) => {
  const { email, password, nombre, rol } = req.body;

  if (!email || !password || !nombre) {
    return res.status(400).json({ error: "Email, contraseña y nombre son requeridos" });
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    user_metadata: { nombre, rol: rol || "trabajador" },
    email_confirm: true,
  });

  if (error) {
    return res.status(400).json({ error: error.message });
  }

  res.status(201).json({ mensaje: "Usuario creado exitosamente", id: data.user.id });
});

module.exports = router;