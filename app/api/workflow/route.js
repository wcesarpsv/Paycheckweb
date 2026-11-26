import {NextResponse} from 'next/server';
import {getCurrentEmployee} from '../../../lib/auth';
import {getServerDatabase} from '../../../lib/supabase';
export const dynamic='force-dynamic';
async function handle(request,action,payload={}){
 try{
  const user=await getCurrentEmployee(request);
  if(!user)return NextResponse.json({error:'session'},{status:401});
  if(['site_save','employee_pay','adjust','payroll'].includes(action)&&!user.is_admin)return NextResponse.json({error:'forbidden'},{status:403});
  if(!['sites','site_save','arrive','checkout','entries','employee_pay','adjust','payroll'].includes(action))return NextResponse.json({error:'operation'},{status:400});
  const {data,error}=action==='payroll'?await getServerDatabase().rpc('paycheckrb_payroll_summary',{p_actor:user.id}):await getServerDatabase().rpc('paycheckrb_workflow',{p_actor:user.id,p_action:action,p_payload:payload});
  if(error){
   const codes = {
    'Localização imprecisa. Ative GPS de alta precisão e tente novamente':'gpsAccuracy',
    'Finalize o registro aberto antes de começar outro':'alreadyOpen',
    'Nenhuma obra cadastrada foi encontrada dentro da área permitida':'outsideSite',
    'Nenhum registro aberto':'noOpen',
    'Informe o motivo da correção':'correctionReason',
    'employee_unavailable':'employee_unavailable',
    'site_unavailable':'site_unavailable',
   };
   return NextResponse.json({error:codes[error.message] || 'operation'},{status:400});
  }
  return NextResponse.json(data,{headers:{'Cache-Control':'no-store'}});
 }catch(e){console.error('Workflow error',e);return NextResponse.json({error:'operation'},{status:503})}
}
export async function GET(request){
 const action=new URL(request.url).searchParams.get('action');
 if(!['sites','entries','payroll'].includes(action))return NextResponse.json({error:'operation'},{status:405});
 return handle(request,action);
}
export async function POST(request){try{const {action,payload}=await request.json();return handle(request,action,payload||{})}catch{return NextResponse.json({error:'operation'},{status:400})}}
