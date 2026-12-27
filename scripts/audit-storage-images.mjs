const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;

if (!url || !key) {
  console.log("ERROR: Supabase URL or secret key not found.");
  process.exit(1);
}

const bucket = "dish-images";
const limit = 1000;
let offset = 0;
let allFiles = [];

while (true) {
  const response = await fetch(
    `${url}/storage/v1/object/list/${bucket}`,
    {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prefix: "",
        limit,
        offset,
        sortBy: { column: "name", order: "asc" }
      })
    }
  );

  if (!response.ok) {
    console.log("Storage API error:", response.status);
    console.log((await response.text()).slice(0, 500));
    process.exit(1);
  }

  const files = await response.json();
  allFiles.push(...files);

  if (files.length < limit) break;
  offset += limit;
}

const images = allFiles.filter(x =>
  /\.(jpg|jpeg|png|webp)$/i.test(x.name)
);

console.log("\n--- SUPABASE STORAGE IMAGE AUDIT ---");
console.log("Bucket:", bucket);
console.log("Total root entries:", allFiles.length);
console.log("Image files:", images.length);

console.log("\n--- IMAGE FILENAMES ---");

for (const file of images) {
  console.log(file.name);
}