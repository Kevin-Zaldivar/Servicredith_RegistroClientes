const express = require("express");
const router = express.Router();
const multer = require("multer");
const supabase = require("../lib/supabase");
const { verificarToken } = require("../middleware/auth");

// Multer en memoria (no guarda en disco, sube directo a Supabase)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // máximo 10 MB por archivo
  fileFilter: (req, file, cb) => {
    const tiposPermitidos = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    if (tiposPermitidos.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Solo se permiten imágenes JPG, PNG, WebP o archivos PDF"));
    }
  },
});

router.use(verificarToken);

// POST /api/documentos/subir/:clienteId
// Campo del form: tipo_documento = dni_frente | dni_reverso | foto_cliente | baucher | constancia_trabajo
router.post("/subir/:clienteId", upload.single("archivo"), async (req, res) => {
  const { clienteId } = req.params;
  const { tipo_documento } = req.body;

  if (!req.file) {
    return res.status(400).json({ error: "No se recibió ningún archivo" });
  }

  const tiposValidos = ["dni_frente", "dni_reverso", "foto_cliente", "baucher", "constancia_trabajo", "otro"];
  if (!tiposValidos.includes(tipo_documento)) {
    return res.status(400).json({ error: "Tipo de documento inválido" });
  }

  // Verificar que el cliente existe
  const { data: cliente, error: clienteError } = await supabase
    .from("clientes")
    .select("id")
    .eq("id", clienteId)
    .single();

  if (clienteError || !cliente) {
    return res.status(404).json({ error: "Cliente no encontrado" });
  }

  // Generar nombre único para el archivo
  const extension = req.file.mimetype === "application/pdf" ? "pdf" : req.file.originalname.split(".").pop();
  const nombreArchivo = `${clienteId}/${tipo_documento}_${Date.now()}.${extension}`;

  // Subir a Supabase Storage (bucket: "documentos-clientes")
  const { error: uploadError } = await supabase.storage
    .from("documentos-clientes")
    .upload(nombreArchivo, req.file.buffer, {
      contentType: req.file.mimetype,
      upsert: true,
    });

  if (uploadError) {
    return res.status(500).json({ error: "Error al subir el archivo: " + uploadError.message });
  }

  // Obtener URL pública del archivo
  const { data: urlData } = supabase.storage
    .from("documentos-clientes")
    .getPublicUrl(nombreArchivo);

  // Guardar referencia en la tabla documentos
  const { data: doc, error: docError } = await supabase
    .from("documentos")
    .insert({
      cliente_id: clienteId,
      tipo_documento,
      nombre_archivo: req.file.originalname,
      ruta_storage: nombreArchivo,
      url_publica: urlData.publicUrl,
      tamanio_bytes: req.file.size,
      subido_por: req.user.id,
    })
    .select()
    .single();

  if (docError) {
    return res.status(500).json({ error: "Archivo subido pero error al guardar referencia" });
  }

  res.status(201).json({
    mensaje: "Documento subido exitosamente",
    documento: doc,
    url: urlData.publicUrl,
  });
});

// GET /api/documentos/:clienteId — listar documentos de un cliente
router.get("/:clienteId", async (req, res) => {
  const { clienteId } = req.params;

  const { data, error } = await supabase
    .from("documentos")
    .select("*")
    .eq("cliente_id", clienteId)
    .order("created_at", { ascending: false });

  if (error) return res.status(500).json({ error: error.message });

  res.json({ documentos: data });
});

// DELETE /api/documentos/:documentoId — eliminar un documento
router.delete("/:documentoId", async (req, res) => {
  const { documentoId } = req.params;

  const { data: doc, error: fetchError } = await supabase
    .from("documentos")
    .select("ruta_storage")
    .eq("id", documentoId)
    .single();

  if (fetchError || !doc) {
    return res.status(404).json({ error: "Documento no encontrado" });
  }

  // Eliminar de Storage
  await supabase.storage.from("documentos-clientes").remove([doc.ruta_storage]);

  // Eliminar de la tabla
  const { error } = await supabase.from("documentos").delete().eq("id", documentoId);

  if (error) return res.status(500).json({ error: error.message });

  res.json({ mensaje: "Documento eliminado correctamente" });
});

module.exports = router;