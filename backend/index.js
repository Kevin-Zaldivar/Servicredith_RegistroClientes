require("dotenv").config();
const express = require("express");
const cors = require("cors");
const clientesRouter = require("./routes/clientes");
const documentosRouter = require("./routes/documentos");
const authRouter = require("./routes/auth");

const app = express();

app.use(cors({ origin: "*" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rutas
app.use("/api/auth", authRouter);
app.use("/api/clientes", clientesRouter);
app.use("/api/documentos", documentosRouter);

// Ruta de prueba para verificar que el servidor funciona
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", mensaje: "Servidor funcionando correctamente" });
});

// Manejo de errores global
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "Error interno del servidor" });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});