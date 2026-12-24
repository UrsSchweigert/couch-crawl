// CloudFront function `crawl-address`: sends every other name of the site on to the one address,
// with path and query. The part after the # never reaches a server; browsers keep it by
// themselves. Only visits to a page move: a page that was open before still gets its pictures and
// sounds here, as another site could not give them to it. setup_domain.py fills in the names and publishes it.
var SITE = "@SITE@";
var OTHERS = "@OTHERS@".split(" ");

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- CloudFront calls it
function handler(event) {
  var request = event.request;
  var host = request.headers.host ? request.headers.host.value.toLowerCase() : "";
  if (OTHERS.indexOf(host) < 0) return request;
  // Browsers say what they fetch it for. Without the header it counts as a visit.
  var purpose = request.headers["sec-fetch-dest"];
  if (purpose && purpose.value !== "document") return request;
  var query = [];
  // Names and values are as they were sent, still encoded.
  Object.keys(request.querystring).forEach(function (name) {
    var given = request.querystring[name];
    (given.multiValue || [given]).forEach(function (one) {
      query.push(one.value === "" ? name : name + "=" + one.value);
    });
  });
  return {
    statusCode: 301,
    statusDescription: "Moved Permanently",
    headers: {
      location: {
        value: "https://" + SITE + request.uri + (query.length ? "?" + query.join("&") : ""),
      },
      // Browsers forget it after five minutes, so that it can be taken back.
      "cache-control": { value: "max-age=300" },
    },
  };
}
