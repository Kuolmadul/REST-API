const express = require("express");

const app = express();
const PORT = 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.text({ type: "application/xml" }));

// ─── In-Memory Database ───────────────────────────────────────────────────────
// This array acts as our database - it stores all reservations
let reservations = [
  {
    reservationReferenceNumber: "BLR-2024-001",
    hotelName: "Blue Lagoon Hotels & Resorts",
    customerName: "John Kamau",
    numberOfRooms: 2,
    checkInDate: "2024-04-01",
    checkOutDate: "2024-04-10",
    totalAmountPayable: "KES 880,000",
    estimatedConfirmationTime: "Within 2 hours",
    customerSupportContact: "+254-700-000-111",
    reservationTime: "2024-03-15T10:30:00Z",
    status: "CONFIRMED"
  }
];

// ─── Helper: Generate Reservation Reference Number ────────────────────────────
function generateRefNumber() {
  const year = new Date().getFullYear();
  const sequence = String(reservations.length + 1).padStart(3, "0");
  return `BLR-${year}-${sequence}`;
}

// ─── Helper: Calculate Total Amount ──────────────────────────────────────────
function calculateTotal(checkInDate, checkOutDate, numberOfRooms) {
  const checkIn = new Date(checkInDate);
  const checkOut = new Date(checkOutDate);
  const nights = Math.ceil((checkOut - checkIn) / (1000 * 60 * 60 * 24));
  const ratePerRoomPerNight = 60000; // KES 60,000 per room per night
  const total = nights * ratePerRoomPerNight * parseInt(numberOfRooms);
  return `KES ${total.toLocaleString()}`;
}

// ─── Helper: Send JSON or XML Response ───────────────────────────────────────
// This function checks the Accept header and responds in the right format
function sendResponse(req, res, statusCode, data) {
  const accept = req.headers["accept"] || "application/json";

  if (accept.includes("application/xml")) {
    // Convert the data object to XML manually
    res.status(statusCode).set("Content-Type", "application/xml").send(objectToXml(data));
  } else {
    res.status(statusCode).set("Content-Type", "application/json").json(data);
  }
}

// ─── Helper: Convert Object to XML ───────────────────────────────────────────
function objectToXml(obj, rootTag = "response") {
  function convert(obj) {
    if (Array.isArray(obj)) {
      return obj.map(item => `<item>${convert(item)}</item>`).join("");
    }
    if (typeof obj === "object" && obj !== null) {
      return Object.entries(obj)
        .map(([key, value]) => `<${key}>${convert(value)}</${key}>`)
        .join("");
    }
    return obj;
  }
  return `<?xml version="1.0" encoding="UTF-8"?><${rootTag}>${convert(obj)}</${rootTag}>`;
}

// ─── Helper: Parse XML Body ───────────────────────────────────────────────────
// Simple XML parser - extracts tag values from XML string
function parseXmlBody(xml) {
  const result = {};
  const tags = ["hotelName", "numberOfRooms", "checkInDate", "checkOutDate", "customerName", "reservationTime", "status"];
  tags.forEach(tag => {
    const match = xml.match(new RegExp(`<${tag}>(.+?)<\/${tag}>`));
    if (match) result[tag] = match[1];
  });
  return result;
}

// =============================================================================
// TASK 1 — POST: Create a New Reservation
// Method:  POST
// URL:     http://localhost:3000/api/reservations
// Headers: Content-Type: application/json OR application/xml
//          Accept:       application/json OR application/xml
// =============================================================================
app.post("/api/reservations", (req, res) => {
  const contentType = req.headers["content-type"] || "";

  // Get the body — parse XML if needed, otherwise use JSON directly
  let body;
  if (contentType.includes("application/xml")) {
    body = parseXmlBody(req.body);
  } else {
    body = req.body;
  }

  const { hotelName, numberOfRooms, checkInDate, checkOutDate, customerName, reservationTime } = body;

  // Validation — make sure all required fields are present
  if (!hotelName || !numberOfRooms || !checkInDate || !checkOutDate || !customerName) {
    return sendResponse(req, res, 400, {
      status: 400,
      error: "Bad Request",
      message: "Missing required fields: hotelName, numberOfRooms, checkInDate, checkOutDate, customerName"
    });
  }

  // Date validation — check-out must be after check-in
  if (new Date(checkOutDate) <= new Date(checkInDate)) {
    return sendResponse(req, res, 400, {
      status: 400,
      error: "Bad Request",
      message: "checkOutDate must be after checkInDate"
    });
  }

  // Build the new reservation object
  const newReservation = {
    reservationReferenceNumber: generateRefNumber(),
    hotelName,
    customerName,
    numberOfRooms: parseInt(numberOfRooms),
    checkInDate,
    checkOutDate,
    totalAmountPayable: calculateTotal(checkInDate, checkOutDate, numberOfRooms),
    estimatedConfirmationTime: "Within 2 hours",
    customerSupportContact: "+254-700-000-111",
    reservationTime: reservationTime || new Date().toISOString(),
    status: "CONFIRMED"
  };

  // Save to our in-memory database
  reservations.push(newReservation);

  // Send back confirmation
  return sendResponse(req, res, 201, {
    status: 201,
    message: "Reservation created successfully",
    data: newReservation
  });
});

// =============================================================================
// TASK 3 — GET ALL: Retrieve All Reservations
// Method:  GET
// URL:     http://localhost:3000/api/reservations
// Headers: Accept: application/json OR application/xml
// =============================================================================
app.get("/api/reservations", (req, res) => {
  return sendResponse(req, res, 200, {
    status: 200,
    message: "Reservations retrieved successfully",
    totalRecords: reservations.length,
    data: reservations
  });
});

// =============================================================================
// TASK 3 — GET ONE: Retrieve a Specific Reservation by ID
// Method:  GET
// URL:     http://localhost:3000/api/reservations/:id
// Example: http://localhost:3000/api/reservations/BLR-2024-001
// Headers: Accept: application/json OR application/xml
// =============================================================================
app.get("/api/reservations/:id", (req, res) => {
  const reservation = reservations.find(r => r.reservationReferenceNumber === req.params.id);

  // Return 404 if not found
  if (!reservation) {
    return sendResponse(req, res, 404, {
      status: 404,
      error: "Not Found",
      message: `Reservation with ID '${req.params.id}' not found`
    });
  }

  return sendResponse(req, res, 200, {
    status: 200,
    message: "Reservation retrieved successfully",
    data: reservation
  });
});

// =============================================================================
// TASK 5 — PUT: Full Update of a Reservation (all fields required)
// Method:  PUT
// URL:     http://localhost:3000/api/reservations/:id
// Headers: Content-Type: application/json
//          Accept:       application/json OR application/xml
// =============================================================================
app.put("/api/reservations/:id", (req, res) => {
  const contentType = req.headers["content-type"] || "";
  let body = contentType.includes("application/xml") ? parseXmlBody(req.body) : req.body;

  const index = reservations.findIndex(r => r.reservationReferenceNumber === req.params.id);

  if (index === -1) {
    return sendResponse(req, res, 404, {
      status: 404,
      error: "Not Found",
      message: `Reservation with ID '${req.params.id}' not found`
    });
  }

  const { hotelName, numberOfRooms, checkInDate, checkOutDate, customerName } = body;

  // PUT requires ALL fields — reject if anything is missing
  if (!hotelName || !numberOfRooms || !checkInDate || !checkOutDate || !customerName) {
    return sendResponse(req, res, 400, {
      status: 400,
      error: "Bad Request",
      message: "PUT requires all fields: hotelName, numberOfRooms, checkInDate, checkOutDate, customerName"
    });
  }

  // Replace the entire reservation record
  reservations[index] = {
    ...reservations[index],      // keep reservationReferenceNumber and reservationTime
    hotelName,
    customerName,
    numberOfRooms: parseInt(numberOfRooms),
    checkInDate,
    checkOutDate,
    totalAmountPayable: calculateTotal(checkInDate, checkOutDate, numberOfRooms),
    lastUpdated: new Date().toISOString()
  };

  return sendResponse(req, res, 200, {
    status: 200,
    message: "Reservation fully updated successfully",
    data: reservations[index]
  });
});

// =============================================================================
// TASK 5 — PATCH: Partial Update (only send fields you want to change)
// Method:  PATCH
// URL:     http://localhost:3000/api/reservations/:id
// Headers: Content-Type: application/json
//          Accept:       application/json OR application/xml
// =============================================================================
app.patch("/api/reservations/:id", (req, res) => {
  const contentType = req.headers["content-type"] || "";
  let body = contentType.includes("application/xml") ? parseXmlBody(req.body) : req.body;

  const index = reservations.findIndex(r => r.reservationReferenceNumber === req.params.id);

  if (index === -1) {
    return sendResponse(req, res, 404, {
      status: 404,
      error: "Not Found",
      message: `Reservation with ID '${req.params.id}' not found`
    });
  }

  // Only update the fields that were actually sent
  const allowedFields = ["hotelName", "numberOfRooms", "checkInDate", "checkOutDate", "customerName", "status"];
  allowedFields.forEach(field => {
    if (body[field] !== undefined) {
      reservations[index][field] = body[field];
    }
  });

  // Recalculate total if dates or rooms changed
  reservations[index].totalAmountPayable = calculateTotal(
    reservations[index].checkInDate,
    reservations[index].checkOutDate,
    reservations[index].numberOfRooms
  );

  reservations[index].lastUpdated = new Date().toISOString();

  return sendResponse(req, res, 200, {
    status: 200,
    message: "Reservation partially updated successfully",
    data: reservations[index]
  });
});

// =============================================================================
// TASK 5 — DELETE: Remove a Reservation
// Method:  DELETE
// URL:     http://localhost:3000/api/reservations/:id
// Example: http://localhost:3000/api/reservations/BLR-2024-001
// =============================================================================
app.delete("/api/reservations/:id", (req, res) => {
  const index = reservations.findIndex(r => r.reservationReferenceNumber === req.params.id);

  if (index === -1) {
    return sendResponse(req, res, 404, {
      status: 404,
      error: "Not Found",
      message: `Reservation with ID '${req.params.id}' not found`
    });
  }

  // Remove from array and keep a copy to confirm what was deleted
  const deleted = reservations.splice(index, 1)[0];

  return sendResponse(req, res, 200, {
    status: 200,
    message: `Reservation '${deleted.reservationReferenceNumber}' deleted successfully`,
    deletedReservation: {
      reservationReferenceNumber: deleted.reservationReferenceNumber,
      customerName: deleted.customerName,
      hotelName: deleted.hotelName,
      checkInDate: deleted.checkInDate,
      checkOutDate: deleted.checkOutDate,
      deletedAt: new Date().toISOString()
    }
  });
});

// ─── Home Route ───────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.send(`
    <h2>🏨 Blue Lagoon Hotels & Resorts — Reservation API</h2>
    <p>Server is running on port ${PORT}</p>
    <h3>Available Endpoints:</h3>
    <ul>
      <li>POST   /api/reservations        — Create reservation</li>
      <li>GET    /api/reservations        — Get all reservations</li>
      <li>GET    /api/reservations/:id    — Get one reservation</li>
      <li>PUT    /api/reservations/:id    — Full update</li>
      <li>PATCH  /api/reservations/:id    — Partial update</li>
      <li>DELETE /api/reservations/:id    — Delete reservation</li>
    </ul>
  `);
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🏨  Blue Lagoon Hotels & Resorts - Reservation API`);
  console.log(`✅  Server running on http://localhost:${PORT}`);
  console.log(`\nEndpoints ready:`);
  console.log(`  POST   http://localhost:${PORT}/api/reservations`);
  console.log(`  GET    http://localhost:${PORT}/api/reservations`);
  console.log(`  GET    http://localhost:${PORT}/api/reservations/:id`);
  console.log(`  PUT    http://localhost:${PORT}/api/reservations/:id`);
  console.log(`  PATCH  http://localhost:${PORT}/api/reservations/:id`);
  console.log(`  DELETE http://localhost:${PORT}/api/reservations/:id\n`);
});