const express = require("express");
const router = express.Router();
const supabase = require("../lib/supabase");
const { verificarToken } = require("../middleware/auth");

// Todas las rutas requieren token
router.use(verificarToken);

// GET /api/clientes — listar todos con búsqueda opcional
router.get("/", async (req, res) => {
  const { buscar, estado, pagina = 1, limite = 20 } = req.query;
  const offset = (pagina - 1) * limite;

  let query = supabase
    .from("clientes")
    .select(`
      id, nombre_completo, numero_telefono, numero_dpi,
      estado_solicitud, monto_solicitado, fecha_registro,
      agente_id, created_at
    `, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + parseInt(limite) - 1);

  if (buscar) {
    query = query.or(
      `nombre_completo.ilike.%${buscar}%,numero_telefono.ilike.%${buscar}%,numero_dpi.ilike.%${buscar}%`
    );
  }

  if (estado) {
    query = query.eq("estado_solicitud", estado);
  }

  const { data, error, count } = await query;

  if (error) return res.status(500).json({ error: error.message });

  res.json({ clientes: data, total: count, pagina: parseInt(pagina), limite: parseInt(limite) });
});

// GET /api/clientes/:id — obtener un cliente con sus referencias y documentos
router.get("/:id", async (req, res) => {
  const { id } = req.params;

  const { data: cliente, error } = await supabase
    .from("clientes")
    .select(`
      *,
      referencias (*),
      documentos (*)
    `)
    .eq("id", id)
    .single();

  if (error) return res.status(404).json({ error: "Cliente no encontrado" });

  res.json(cliente);
});

// POST /api/clientes — crear nuevo cliente
router.post("/", async (req, res) => {
  const {
    nombre_completo,
    numero_telefono,
    numero_dpi,
    fecha_nacimiento,
    estado_civil,
    numero_dependientes,
    direccion_completa,
    latitud,
    longitud,
    tipo_trabajo,
    ingresos_mensuales,
    monto_solicitado,
    plazo_meses,
    tiene_deudas_activas,
    descripcion_deudas,
    observaciones,
    referencias,
  } = req.body;

  // Validaciones mínimas
  if (!nombre_completo || !numero_telefono || !numero_dpi) {
    return res.status(400).json({
      error: "Nombre completo, teléfono y DPI son obligatorios",
    });
  }

  // Verificar que el DPI no esté ya registrado
  const { data: existente } = await supabase
    .from("clientes")
    .select("id")
    .eq("numero_dpi", numero_dpi)
    .single();

  if (existente) {
    return res.status(409).json({ error: "Ya existe un cliente con ese número de DPI" });
  }

  // Crear el cliente
  const { data: cliente, error } = await supabase
    .from("clientes")
    .insert({
      nombre_completo,
      numero_telefono,
      numero_dpi,
      fecha_nacimiento,
      estado_civil,
      numero_dependientes,
      direccion_completa,
      latitud,
      longitud,
      tipo_trabajo,
      ingresos_mensuales,
      monto_solicitado,
      plazo_meses,
      tiene_deudas_activas: tiene_deudas_activas || false,
      descripcion_deudas,
      observaciones,
      estado_solicitud: "pendiente",
      agente_id: req.user.id,
      fecha_registro: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });

  // Insertar referencias si vienen en el body
  if (referencias && referencias.length > 0) {
    const refsConId = referencias.map((r) => ({ ...r, cliente_id: cliente.id }));
    const { error: refError } = await supabase.from("referencias").insert(refsConId);
    if (refError) console.error("Error guardando referencias:", refError.message);
  }

  res.status(201).json({ mensaje: "Cliente registrado exitosamente", cliente });
});

// PATCH /api/clientes/:id — actualizar estado o datos del cliente
router.patch("/:id", async (req, res) => {
  const { id } = req.params;
  const cambios = req.body;

  // No permitir cambiar el agente o la fecha de registro
  delete cambios.agente_id;
  delete cambios.fecha_registro;
  cambios.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from("clientes")
    .update(cambios)
    .eq("id", id)
    .select()
    .single();

  if (error) return res.status(500).json({ error: error.message });

  res.json({ mensaje: "Cliente actualizado", cliente: data });
});

module.exports = router;