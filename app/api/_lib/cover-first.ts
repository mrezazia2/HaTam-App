export function coverFirst<T extends {objectKey:string}>(rows:T[],cover:string|null){
  if(!cover)return rows;
  const index=rows.findIndex(({objectKey})=>cover.split("&")[0]==="/api/property-media?key="+encodeURIComponent(objectKey)||cover==="/api/property-media?key="+objectKey);
  return index>0?[rows[index],...rows.slice(0,index),...rows.slice(index+1)]:rows;
}
