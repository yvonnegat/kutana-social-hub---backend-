require("dotenv").config();
const express = require("express");
const cors = require("cors");

const apiRoutes = require("./routes/api");
const ussdRoutes = require("./routes/ussd");
const smsInboundRoutes = require("./routes/smsInbound");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // Africa's Talking posts form-encoded data

app.use("/api", apiRoutes);
app.use("/ussd", ussdRoutes);           // Set this as your USSD callback URL in the AT dashboard
app.use("/sms/incoming", smsInboundRoutes); // Set this as your SMS "incoming messages" callback URL

app.get("/", (req, res) => res.send("Kutana backend is running."));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Kutana backend listening on http://localhost:${PORT}`);
  console.log(`USSD callback:        http://localhost:${PORT}/ussd`);
  console.log(`SMS incoming callback: http://localhost:${PORT}/sms/incoming`);
});
