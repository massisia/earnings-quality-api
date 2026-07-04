const Anthropic = require("@anthropic-ai/sdk");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const { query, stats } = req.body;

  if (!query) {
    return res.status(400).json({ error: "No query provided" });
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const avgScore = stats && stats.universeAvg ? stats.universeAvg : "0.306";
  const sectorAverages = stats && stats.sectorAverages ? stats.sectorAverages : {};

  var message = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 600,
    temperature: 0,
    tools: [{ type: "web_search_20250305", name: "web_search" }],
    messages: [{
      role: "user",
      content: "You are a senior financial analyst. Answer this query using web search for current information: " + query + "\n\nIf the query is about a specific company or sector, search for recent earnings, cash flow, and financial performance data.\n\nContext from our S&P 500 earnings quality dataset:\n- Average earnings quality score: " + avgScore + "\n- Sector averages: " + JSON.stringify(sectorAverages) + "\n\nAlso determine if any filters should be applied to our dataset (sector, score range, CCR range, accrual ratio range).\n\nRespond with ONLY valid JSON, no markdown:\n{\"filters\": {}, \"response\": \"2 sentence finding with specific numbers\", \"insight\": \"1-2 sentence standout finding\"}"
    }]
  });

  var text = message.content
    .filter(function(b) { return b.type === "text"; })
    .map(function(b) { return b.text; })
    .join("");

  var clean = text.replace(/```json|```/g, "").trim();

  try {
    var result = JSON.parse(clean);
    return res.status(200).json(result);
  } catch (e) {
    return res.status(500).json({ error: "Could not parse response", raw: text });
  }
};