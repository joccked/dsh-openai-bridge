using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

var baseUrl = Environment.GetEnvironmentVariable("OPENAI_BASE_URL") ?? "http://127.0.0.1:8787/v1";
var key = Environment.GetEnvironmentVariable("OPENAI_API_KEY") ?? throw new ArgumentException("Set OPENAI_API_KEY.");
using var http = new HttpClient { BaseAddress = new Uri(baseUrl.TrimEnd('/') + "/"), Timeout = TimeSpan.FromMinutes(2) };
http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", key);
var catalog = await http.GetFromJsonAsync<JsonObject>("models");
var model = Environment.GetEnvironmentVariable("BRIDGE_MODEL") ?? catalog?["data"]?[0]?["id"]?.GetValue<string>()
    ?? throw new InvalidOperationException("No registered model.");

async Task<JsonObject> Post(string path, object body, string? requestKey = null)
{
    using var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = JsonContent.Create(body) };
    if (requestKey is not null) request.Headers.Add("Idempotency-Key", requestKey);
    using var response = await http.SendAsync(request);
    response.EnsureSuccessStatusCode();
    return await response.Content.ReadFromJsonAsync<JsonObject>() ?? throw new InvalidDataException();
}
static JsonObject User(string text) => new() { ["role"] = "user", ["content"] = text };
var first = new JsonArray(User("请用一句话介绍你自己。"));
var single = await Post("chat/completions", new { model, messages = first, context_mode = "none" });
Console.WriteLine(single["choices"]?[0]?["message"]?["content"]);

var sessionId = (await Post("sessions", new { model }))["id"]!.GetValue<string>();
var path = "sessions/" + Uri.EscapeDataString(sessionId);
try
{
    async Task Turn(JsonArray messages)
    {
        var reply = await Post("chat/completions", new { model, messages, session_id = sessionId, context_mode = "managed" },
            Guid.NewGuid().ToString());
        Console.WriteLine(reply["choices"]?[0]?["message"]?["content"]);
    }
    await Turn(first);
    await Post(path + "/close", new {});
    var history = (await http.GetFromJsonAsync<JsonObject>(path + "/messages"))!["data"]!.AsArray();
    history.Add(User("再简短一些。"));
    await Turn(history);
    await Post(path + "/reset", new {});
}
finally
{
    using var deleted = await http.DeleteAsync(path);
    deleted.EnsureSuccessStatusCode();
}
