import {NextResponse} from 'next/server';
export function middleware(req){const p=process.env.DASHBOARD_PASSWORD;if(!p)return new NextResponse('Configure DASHBOARD_PASSWORD',{status:503});const a=req.headers.get('authorization');try{if(a?.startsWith('Basic ')&&atob(a.slice(6))==='admin:'+p)return NextResponse.next()}catch{}return new NextResponse('Authentication required',{status:401,headers:{'WWW-Authenticate':'Basic realm="LeadRescue"'}})}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico).*)']};
