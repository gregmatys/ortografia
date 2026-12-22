import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Porównanie całych plików JPEG wykrywa nawet minimalne różnice antyaliasingu.
// Drugi filtr w galerii korzysta z uśrednionej jasności i koloru. Oryginały
// pozostają w raporcie również wtedy, gdy różnice są małe.
async function sampleBatch(frames) {
  return Promise.all(frames.map(async ({jpeg,width,height}) => {
    const bytes=Uint8Array.from(atob(jpeg), c=>c.charCodeAt(0));
    const image=await createImageBitmap(new Blob([bytes],{type:"image/jpeg"}));
    if (image.width!==width || image.height!==height)
      throw Error("Nieoczekiwany rozmiar zrzutu " + image.width + " × " + image.height + " / " + width + " × " + height);
    const canvas=document.createElement("canvas");
    function sample(w,h) {
      canvas.width=w; canvas.height=h;
      const ctx=canvas.getContext("2d", {willReadFrequently:true});
      ctx.imageSmoothingQuality="high";
      ctx.drawImage(image,0,0,w,h);
      return ctx.getImageData(0,0,w,h).data;
    }
    const luma=sample(32,32), rgb=sample(8,8);
    image.close();
    const values=[];
    for (let i=0;i<luma.length;i+=4) values.push(Math.round((luma[i]+2*luma[i+1]+luma[i+2])/4));
    if (Math.max(...values)-Math.min(...values)<12) throw Error("Jednolity obraz");
    for (let i=0;i<rgb.length;i+=4) values.push(rgb[i],rgb[i+1],rgb[i+2]);
    return btoa(String.fromCharCode(...values));
  }));
}

export async function writeReport(browser,out,manifest) {
  const page=await browser.newPage();
  const shots=manifest.screens.flatMap(r=>Object.values(r.images));
  try {
    for(let i=0;i<shots.length;i+=16) {
      const batch=shots.slice(i,i+16);
      const samples=await page.evaluate(sampleBatch,batch.map(({width,height,path})=>({
        width,height,jpeg:readFileSync(join(out,path)).toString("base64"),
      })));
      batch.forEach((s,j)=>{s.sample=samples[j];});
    }
  } catch(e) {
    manifest.errors.push("Kontrola obrazów · " + e.message);
  } finally { await page.close(); }
  const data = JSON.stringify(manifest);
  writeFileSync(join(out,"manifest.json"), data);
  const template = readFileSync(new URL("gallery.html",import.meta.url),"utf8");
  writeFileSync(join(out,"index.html"),template.replace("/*DATA*/",()=>data.replaceAll("<","\\u003c")));
}
