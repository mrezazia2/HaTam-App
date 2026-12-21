const common=new Set(["password123","12345678","123456789","qwerty123"]);
export function validAdminPassword(password:unknown,mobile:string){
 return typeof password==="string" && password.length>=8 && password.length<=128 &&
  /\p{L}/u.test(password) && /[0-9]/.test(password) && !common.has(password.toLowerCase()) && !password.includes(mobile);
}
