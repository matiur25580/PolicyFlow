import "express-async-errors";
import {createHash,createHmac,randomBytes,scrypt as scryptCallback,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {Router,type Request,type Response,type NextFunction} from "express";
import mongoose,{Schema} from "mongoose";
import {z} from "zod";
import {env} from "./config/env.js";
const scrypt=promisify(scryptCallback),roles=["owner","admin","policy_owner","approver","employee","viewer"] as const;
type Role=typeof roles[number];type Principal={userId:string;organizationId:string;role:Role};type AuthRequest=Request&{principal?:Principal};
const model=(n:string,s:mongoose.Schema)=>mongoose.models[n]??mongoose.model<any>(n,s);
const User=model("PolicyUser",new Schema({name:{type:String,required:true,trim:true},email:{type:String,required:true,lowercase:true,unique:true},passwordHash:{type:String,required:true}},{timestamps:true}));
const Organization=model("PolicyOrganization",new Schema({name:{type:String,required:true}},{timestamps:true}));
const Membership=model("PolicyMembership",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},userId:{type:Schema.Types.ObjectId,required:true,index:true},role:{type:String,enum:roles,required:true},team:{type:String,default:""},status:{type:String,enum:["active","suspended"],default:"active"}},{timestamps:true}).index({organizationId:1,userId:1},{unique:true}));
const Session=model("PolicySession",new Schema({userId:{type:Schema.Types.ObjectId,required:true,index:true},organizationId:{type:Schema.Types.ObjectId,required:true,index:true},tokenHash:{type:String,required:true,unique:true},expiresAt:{type:Date,required:true,index:{expires:0}},revokedAt:Date},{timestamps:true}));
const Policy=model("PolicyRecord",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},title:{type:String,required:true,trim:true,maxlength:180},slug:{type:String,required:true,lowercase:true},summary:{type:String,maxlength:2000,default:""},category:{type:String,required:true,maxlength:100},ownerTeam:{type:String,required:true,maxlength:120},ownerUserId:{type:Schema.Types.ObjectId,required:true},status:{type:String,enum:["draft","in_review","approved","published","rejected","archived"],default:"draft"},currentVersionId:{type:Schema.Types.ObjectId,default:null},effectiveAt:Date,nextReviewAt:Date,createdBy:{type:Schema.Types.ObjectId,required:true}},{timestamps:true}).index({organizationId:1,slug:1},{unique:true}).index({organizationId:1,status:1,category:1}));
const Version=model("PolicyVersion",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionNumber:{type:Number,required:true,min:1},contentMarkdown:{type:String,required:true,maxlength:50000},changeSummary:{type:String,maxlength:2000,default:""},status:{type:String,enum:["draft","in_review","approved","published","superseded"],default:"draft"},createdBy:{type:Schema.Types.ObjectId,required:true},approvedAt:Date,publishedAt:Date},{timestamps:true}).index({organizationId:1,policyId:1,versionNumber:1},{unique:true}));
const Workflow=model("PolicyApprovalWorkflow",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionId:{type:Schema.Types.ObjectId,required:true},status:{type:String,enum:["pending","approved","rejected"],default:"pending"},submittedBy:{type:Schema.Types.ObjectId,required:true},completedAt:Date},{timestamps:true}).index({organizationId:1,policyId:1,status:1}));
const ApprovalStep=model("PolicyApprovalStep",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},workflowId:{type:Schema.Types.ObjectId,required:true,index:true},sequence:{type:Number,required:true},approverId:{type:Schema.Types.ObjectId,required:true},status:{type:String,enum:["queued","pending","approved","rejected"],default:"queued"},decisionNote:{type:String,maxlength:1500,default:""},decidedAt:Date},{timestamps:true}).index({organizationId:1,workflowId:1,sequence:1},{unique:true}));
const Campaign=model("PolicyAcknowledgementCampaign",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionId:{type:Schema.Types.ObjectId,required:true},title:{type:String,required:true,maxlength:180},targetTeam:{type:String,default:""},dueAt:{type:Date,required:true},status:{type:String,enum:["active","closed"],default:"active"},createdBy:{type:Schema.Types.ObjectId,required:true}},{timestamps:true}));
const Acknowledgement=model("PolicyAcknowledgement",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},campaignId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionId:{type:Schema.Types.ObjectId,required:true},userId:{type:Schema.Types.ObjectId,required:true},acknowledgedAt:{type:Date,default:Date.now},attestationText:{type:String,maxlength:1000,default:"I acknowledge this policy."}},{timestamps:true}).index({organizationId:1,campaignId:1,userId:1},{unique:true}));
const Review=model("PolicyReviewSchedule",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionId:{type:Schema.Types.ObjectId,required:true,index:true},reviewerId:{type:Schema.Types.ObjectId,required:true,index:true},dueAt:{type:Date,required:true},status:{type:String,enum:["scheduled","completed","cancelled"],default:"scheduled"},outcome:{type:String,enum:["retain","revise","retire"],default:null},effectiveness:{type:String,enum:["effective","partially_effective","ineffective"],default:null},checklist:{type:[{criterion:{type:String,enum:["accuracy","regulatory_alignment","operational_fit","ownership","evidence_quality"],required:true},rating:{type:String,enum:["effective","needs_improvement","not_applicable"],required:true},note:{type:String,maxlength:1000,default:""}}],default:[]},notes:{type:String,maxlength:2000,default:""},followUpPlan:{type:String,maxlength:3000,default:""},followUpDueAt:Date,followUpFindingId:Schema.Types.ObjectId,nextReviewAt:Date,reviewedBy:{type:Schema.Types.ObjectId,default:null},completedAt:Date,createdBy:{type:Schema.Types.ObjectId,required:true}},{timestamps:true}).index({organizationId:1,status:1,dueAt:1}).index({organizationId:1,reviewerId:1,status:1}).index({organizationId:1,policyId:1,versionId:1}));
const Evidence=model("PolicyEvidenceReference",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionId:{type:Schema.Types.ObjectId,default:null},fileName:{type:String,required:true,maxlength:180},mediaType:{type:String,required:true,maxlength:120},referenceUrl:{type:String,required:true,maxlength:2048},sha256:{type:String,match:/^[a-f0-9]{64}$/i},note:{type:String,maxlength:1200,default:""},createdBy:{type:Schema.Types.ObjectId,required:true}},{timestamps:true}));
const PolicyException=model("PolicyExceptionRequest",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionId:{type:Schema.Types.ObjectId,required:true},requesterId:{type:Schema.Types.ObjectId,required:true,index:true},reason:{type:String,enum:["regulatory","operational","technical","business_continuity","other"],required:true},justification:{type:String,required:true,maxlength:3000},compensatingControls:{type:String,required:true,maxlength:3000},requestedUntil:{type:Date,required:true},status:{type:String,enum:["pending","approved","rejected","revoked"],default:"pending"},reviewerId:{type:Schema.Types.ObjectId,default:null},decisionNote:{type:String,maxlength:2000,default:""},decidedAt:Date,revokedAt:Date,revocationNote:{type:String,maxlength:1000,default:""}},{timestamps:true}).index({organizationId:1,status:1,createdAt:-1}).index({organizationId:1,requesterId:1,createdAt:-1}).index({organizationId:1,policyId:1,createdAt:-1}));
const Finding=model("PolicyGovernanceFinding",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionId:{type:Schema.Types.ObjectId,default:null},reportedBy:{type:Schema.Types.ObjectId,required:true,index:true},assignedTo:{type:Schema.Types.ObjectId,required:true,index:true},title:{type:String,required:true,trim:true,maxlength:180},category:{type:String,enum:["control_gap","documentation","access","training","process","technical","other"],required:true},severity:{type:String,enum:["low","medium","high","critical"],required:true},description:{type:String,required:true,maxlength:4000},remediationPlan:{type:String,required:true,maxlength:3000},dueAt:{type:Date,required:true},status:{type:String,enum:["open","in_progress","risk_accepted","resolved","closed"],default:"open"},riskAcceptanceNote:{type:String,maxlength:2000,default:""},resolutionNote:{type:String,maxlength:2000,default:""},resolutionEvidenceUrl:{type:String,maxlength:2048,default:""},resolvedBy:Schema.Types.ObjectId,resolvedAt:Date,closedBy:Schema.Types.ObjectId,closedAt:Date,reopenedNote:{type:String,maxlength:1000,default:""}},{timestamps:true}).index({organizationId:1,status:1,severity:1,dueAt:1}).index({organizationId:1,assignedTo:1,status:1}).index({organizationId:1,policyId:1,createdAt:-1}));
const ChangeImpactPlan=model("PolicyChangeImpactPlan",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},versionId:{type:Schema.Types.ObjectId,required:true,index:true},title:{type:String,required:true,trim:true,maxlength:180},impactLevel:{type:String,enum:["low","moderate","high","critical"],required:true},impactedTeams:{type:[String],required:true,validate:{validator:(v:string[])=>v.length>0&&v.length<=20&&new Set(v).size===v.length,message:"Select one or more unique impacted teams"}},requiredActions:{type:String,required:true,maxlength:3000},communicationChannel:{type:String,enum:["email","intranet","team_meeting","training","other"],required:true},communicationPlan:{type:String,required:true,maxlength:2500},plannedAt:{type:Date,required:true},dueAt:{type:Date,required:true},ownerId:{type:Schema.Types.ObjectId,required:true,index:true},status:{type:String,enum:["draft","planned","in_progress","completed","cancelled"],default:"draft"},communicationNote:{type:String,maxlength:2000,default:""},completionNote:{type:String,maxlength:2000,default:""},completedAt:Date,createdBy:{type:Schema.Types.ObjectId,required:true},updatedBy:{type:Schema.Types.ObjectId,required:true}},{timestamps:true}).index({organizationId:1,status:1,dueAt:1}).index({organizationId:1,ownerId:1,status:1}).index({organizationId:1,policyId:1,versionId:1}));
const ControlMapping=model("PolicyControlMapping",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},policyId:{type:Schema.Types.ObjectId,required:true,index:true},framework:{type:String,enum:["ISO_27001_2022","NIST_CSF_2_0","SOC_2","HIPAA","GDPR","CIS_CONTROLS_V8","CUSTOM"],required:true},frameworkLabel:{type:String,required:true,maxlength:120},controlReference:{type:String,required:true,trim:true,maxlength:100},controlTitle:{type:String,required:true,trim:true,maxlength:180},mappingType:{type:String,enum:["primary","supporting"],default:"primary"},coverageStatus:{type:String,enum:["mapped","needs_review","not_applicable","retired"],default:"needs_review"},rationale:{type:String,required:true,maxlength:2500},ownerId:{type:Schema.Types.ObjectId,required:true},evidenceReferenceIds:{type:[Schema.Types.ObjectId],default:[]},createdBy:{type:Schema.Types.ObjectId,required:true},updatedBy:{type:Schema.Types.ObjectId,required:true}},{timestamps:true}).index({organizationId:1,policyId:1,framework:1,controlReference:1},{unique:true}).index({organizationId:1,framework:1,coverageStatus:1}).index({organizationId:1,ownerId:1,coverageStatus:1}));
const Audit=model("PolicyAuditEvent",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},actorId:{type:Schema.Types.ObjectId,required:true},action:{type:String,required:true},entityType:{type:String,required:true},entityId:{type:String,required:true},metadata:{type:Schema.Types.Mixed,default:{}}},{timestamps:true}));
const AssurancePack=model("PolicyGovernanceAssurancePack",new Schema({organizationId:{type:Schema.Types.ObjectId,required:true,index:true},label:{type:String,required:true,trim:true,maxlength:100},createdBy:{type:Schema.Types.ObjectId,required:true},generatedAt:{type:Date,required:true,immutable:true},snapshotHash:{type:String,required:true,match:/^[a-f0-9]{64}$/,immutable:true},manifest:{type:Schema.Types.Mixed,required:true,immutable:true},recordCounts:{type:Schema.Types.Mixed,required:true,immutable:true},datasets:{type:Schema.Types.Mixed,required:true,immutable:true}},{timestamps:true}).index({organizationId:1,createdAt:-1}));
const email=z.string().email().max(254).transform(v=>v.toLowerCase()),id=z.string().regex(/^[a-f\d]{24}$/i);
const register=z.object({name:z.string().trim().min(2).max(100),email,password:z.string().min(12).max(128),organizationName:z.string().trim().min(2).max(120)}).strict();
const login=z.object({email,password:z.string().min(1).max(128)}).strict();
function digest(v:string){return createHash("sha256").update(v).digest("hex");}
async function hash(v:string){const salt=randomBytes(16).toString("hex"),key=await scrypt(v,salt,64) as Buffer;return salt+":"+key.toString("hex");}
async function check(v:string,stored:string){const [salt,key]=stored.split(":");if(!salt||!key)return false;const actual=await scrypt(v,salt,64) as Buffer,expected=Buffer.from(key,"hex");return expected.length===actual.length&&timingSafeEqual(expected,actual);}
function sign(p:Principal){const data=Buffer.from(JSON.stringify({...p,exp:Date.now()+900000})).toString("base64url");return data+"."+createHmac("sha256",env.JWT_SECRET).update(data).digest("base64url");}
function verify(token:string):Principal|null{const [data,sig]=token.split(".");if(!data||!sig)return null;const expected=createHmac("sha256",env.JWT_SECRET).update(data).digest(),actual=Buffer.from(sig,"base64url");if(actual.length!==expected.length||!timingSafeEqual(expected,actual))return null;try{const v=JSON.parse(Buffer.from(data,"base64url").toString()) as Principal&{exp:number};return v.exp>Date.now()&&roles.includes(v.role)?{userId:v.userId,organizationId:v.organizationId,role:v.role}:null;}catch{return null;}}
async function issue(p:Principal){const refreshToken=randomBytes(48).toString("base64url");await Session.create({userId:p.userId,organizationId:p.organizationId,tokenHash:digest(refreshToken),expiresAt:new Date(Date.now()+30*86400000)});return {accessToken:sign(p),refreshToken,expiresIn:900};}
async function auth(req:AuthRequest,res:Response,next:NextFunction){const h=req.header("authorization")||"",p=h.startsWith("Bearer ")?verify(h.slice(7)):null;if(!p)return res.status(401).json({error:{code:"UNAUTHORIZED",message:"A valid access token is required"}});const m=await Membership.findOne({organizationId:p.organizationId,userId:p.userId,status:"active"}).lean() as {role:Role}|null;if(!m||m.role!==p.role)return res.status(403).json({error:{code:"MEMBERSHIP_REQUIRED",message:"Active membership required"}});req.principal=p;return next();}
function permit(...allowed:Role[]){return(req:AuthRequest,res:Response,next:NextFunction)=>{if(!req.principal||!allowed.includes(req.principal.role))return res.status(403).json({error:{code:"FORBIDDEN",message:"Insufficient permissions"}});return next();};}
async function audit(p:Principal,action:string,type:string,idValue:string,metadata:Record<string,unknown>={}){await Audit.create({organizationId:p.organizationId,actorId:p.userId,action,entityType:type,entityId:idValue,metadata});}
const router=Router();
router.post("/auth/register",async(req,res)=>{const v=register.parse(req.body);if(await User.exists({email:v.email}))return res.status(409).json({error:{code:"EMAIL_IN_USE",message:"Email already registered"}});const u=await User.create({name:v.name,email:v.email,passwordHash:await hash(v.password)}),o=await Organization.create({name:v.organizationName});await Membership.create({organizationId:o._id,userId:u._id,role:"owner"});const p:Principal={userId:String(u._id),organizationId:String(o._id),role:"owner"};return res.status(201).json({user:{id:p.userId,name:u.name,email:u.email},organization:{id:p.organizationId,name:o.name},...await issue(p)});});
router.post("/auth/login",async(req,res)=>{const v=login.parse(req.body),u=await User.findOne({email:v.email});if(!u||!(await check(v.password,u.passwordHash)))return res.status(401).json({error:{code:"INVALID_CREDENTIALS",message:"Email or password is incorrect"}});const m=await Membership.findOne({userId:u._id,status:"active"}).sort({createdAt:1}).lean() as {organizationId:mongoose.Types.ObjectId;role:Role}|null;if(!m)return res.status(403).json({error:{code:"NO_WORKSPACE",message:"No active workspace membership"}});const o=await Organization.findById(m.organizationId).lean() as {name:string}|null,p:Principal={userId:String(u._id),organizationId:String(m.organizationId),role:m.role};return res.json({user:{id:p.userId,name:u.name,email:u.email},organization:{id:p.organizationId,name:o?.name},...await issue(p)});});
router.post("/auth/refresh",async(req,res)=>{const v=z.string().min(32).safeParse(req.body?.refreshToken);if(!v.success)return res.status(400).json({error:{code:"INVALID_REFRESH_TOKEN",message:"Refresh token required"}});const s=await Session.findOneAndUpdate({tokenHash:digest(v.data),revokedAt:null,expiresAt:{$gt:new Date()}},{$set:{revokedAt:new Date()}},{new:false});if(!s)return res.status(401).json({error:{code:"INVALID_REFRESH_TOKEN",message:"Refresh token invalid or expired"}});const m=await Membership.findOne({userId:s.userId,organizationId:s.organizationId,status:"active"}).lean() as {role:Role}|null;if(!m)return res.status(403).json({error:{code:"MEMBERSHIP_REQUIRED",message:"Active membership required"}});return res.json(await issue({userId:String(s.userId),organizationId:String(s.organizationId),role:m.role}));});
router.post("/auth/logout",async(req,res)=>{const v=z.string().min(32).safeParse(req.body?.refreshToken);if(v.success)await Session.updateOne({tokenHash:digest(v.data),revokedAt:null},{$set:{revokedAt:new Date()}});return res.status(204).send();});
router.use(auth);
router.get("/auth/me",async(req:AuthRequest,res)=>{const p=req.principal!,[user,organization]=await Promise.all([User.findById(p.userId).select("name email").lean(),Organization.findById(p.organizationId).select("name").lean()]);return res.json({user,organization,role:p.role});});
router.get("/members",async(req:AuthRequest,res)=>{const p=req.principal!,members=await Membership.find({organizationId:p.organizationId,status:"active"}).lean(),items=[];for(const m of members){const user=await User.findById(m.userId).select("name email").lean() as any;if(user)items.push({id:String(m.userId),name:user.name,email:user.email,role:m.role,team:m.team||""});}return res.json({items});});

router.patch("/members/:id",permit("owner","admin"),async(req:AuthRequest,res)=>{
 const p=req.principal!,memberId=id.parse(req.params.id),v=z.object({role:z.enum(roles),team:z.string().trim().max(120).default(""),status:z.enum(["active","suspended"]).default("active")}).strict().parse(req.body);
 const target=await Membership.findOne({organizationId:p.organizationId,userId:memberId});
 if(!target)return res.status(404).json({error:{code:"MEMBER_NOT_FOUND",message:"Workspace member not found"}});
 if(String(target.userId)===p.userId)return res.status(409).json({error:{code:"SELF_MEMBERSHIP_CHANGE",message:"You cannot change your own workspace membership"}});
 if(target.role==="owner"&&p.role!=="owner")return res.status(403).json({error:{code:"OWNER_MANAGEMENT_REQUIRED",message:"Only an owner can change another owner's membership"}});
 if(v.role==="owner"&&p.role!=="owner")return res.status(403).json({error:{code:"OWNER_GRANT_REQUIRED",message:"Only an owner can grant owner access"}});
 if(target.role==="owner"&&(v.role!=="owner"||v.status!=="active")){
  const owners=await Membership.countDocuments({organizationId:p.organizationId,role:"owner",status:"active"});
  if(owners<=1)return res.status(409).json({error:{code:"LAST_OWNER_REQUIRED",message:"A workspace must retain at least one active owner"}});
 }
 target.role=v.role;target.team=v.team;target.status=v.status;await target.save();
 await audit(p,"workspace.member_updated","membership",String(memberId),{role:v.role,team:v.team,status:v.status});
 return res.json({id:String(target.userId),role:target.role,team:target.team,status:target.status});
});

router.get("/dashboard",async(req:AuthRequest,res)=>{const organizationId=req.principal!.organizationId,[policies,published,pending,campaigns,overdue]=await Promise.all([Policy.countDocuments({organizationId}),Policy.countDocuments({organizationId,status:"published"}),Workflow.countDocuments({organizationId,status:"pending"}),Campaign.countDocuments({organizationId,status:"active"}),Review.countDocuments({organizationId,status:"scheduled",dueAt:{$lt:new Date()}})]);return res.json({metrics:{policies,published,pendingApprovals:pending,activeCampaigns:campaigns,overdueReviews:overdue}});});
router.get("/policies",async(req:AuthRequest,res)=>{const p=req.principal!,filter:Record<string,unknown>={organizationId:p.organizationId};if(["draft","in_review","approved","published","rejected","archived"].includes(String(req.query.status)))filter.status=req.query.status;if(typeof req.query.search==="string"&&req.query.search.trim())filter.title={$regex:req.query.search.trim().slice(0,80),$options:"i"};const items=await Policy.find(filter).sort({updatedAt:-1}).limit(100).lean();return res.json({items});});
router.post("/policies",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{const p=req.principal!,v=z.object({title:z.string().trim().min(3).max(180),slug:z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),summary:z.string().max(2000).default(""),category:z.string().trim().min(2).max(100),ownerTeam:z.string().trim().min(2).max(120)}).strict().parse(req.body),policy=await Policy.create({...v,organizationId:p.organizationId,ownerUserId:p.userId,createdBy:p.userId});await audit(p,"policy.created","policy",String(policy._id));return res.status(201).json(policy);});
router.get("/policies/:id",async(req:AuthRequest,res)=>{const p=req.principal!,policyId=id.parse(req.params.id),policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId}).lean();if(!policy)return res.status(404).json({error:{code:"POLICY_NOT_FOUND",message:"Policy not found"}});const [versions,workflows,reviews,evidence,campaigns]=await Promise.all([Version.find({organizationId:p.organizationId,policyId}).sort({versionNumber:-1}).lean(),Workflow.find({organizationId:p.organizationId,policyId}).sort({createdAt:-1}).limit(10).lean(),Review.find({organizationId:p.organizationId,policyId}).sort({dueAt:1}).lean(),Evidence.find({organizationId:p.organizationId,policyId}).sort({createdAt:-1}).lean(),Campaign.find({organizationId:p.organizationId,policyId}).sort({createdAt:-1}).lean()]);return res.json({policy,versions,workflows,reviews,evidence,campaigns});});
router.post("/policies/:id/versions",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({contentMarkdown:z.string().trim().min(20).max(50000),changeSummary:z.string().max(2000).default("")}).strict().parse(req.body),policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId});if(!policy)return res.status(404).json({error:{code:"POLICY_NOT_FOUND",message:"Policy not found"}});if(!["draft","rejected","published"].includes(policy.status))return res.status(409).json({error:{code:"POLICY_LOCKED",message:"Policy cannot be revised while approval is in progress"}});const latest=await Version.findOne({organizationId:p.organizationId,policyId}).sort({versionNumber:-1}).lean() as {versionNumber:number}|null,version=await Version.create({organizationId:p.organizationId,policyId,versionNumber:(latest?.versionNumber||0)+1,contentMarkdown:v.contentMarkdown,changeSummary:v.changeSummary,createdBy:p.userId});await Policy.updateOne({_id:policyId,organizationId:p.organizationId},{$set:{status:"draft"}});await audit(p,"policy.version_created","policy_version",String(version._id),{versionNumber:version.versionNumber});return res.status(201).json(version);});
router.post("/policies/:id/submit",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({versionId:id,approverIds:z.array(id).min(1).max(10)}).strict().parse(req.body),policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId}),version=await Version.findOne({_id:v.versionId,policyId,organizationId:p.organizationId});if(!policy||!version)return res.status(404).json({error:{code:"POLICY_VERSION_NOT_FOUND",message:"Policy or version not found"}});if(!["draft","rejected"].includes(policy.status)||version.status!=="draft")return res.status(409).json({error:{code:"INVALID_POLICY_STATE",message:"Only a draft version can be submitted"}});const unique=[...new Set(v.approverIds)];if(unique.length!==v.approverIds.length)return res.status(400).json({error:{code:"DUPLICATE_APPROVER",message:"Approver list must be unique"}});const members=await Membership.find({organizationId:p.organizationId,userId:{$in:unique},status:"active"}).select("userId").lean();if(members.length!==unique.length)return res.status(400).json({error:{code:"INVALID_APPROVER",message:"Every approver must be an active workspace member"}});const workflow=await Workflow.create({organizationId:p.organizationId,policyId,versionId:v.versionId,submittedBy:p.userId}),steps=await ApprovalStep.insertMany(unique.map((userId,index)=>({organizationId:p.organizationId,workflowId:workflow._id,sequence:index+1,approverId:userId,status:index===0?"pending":"queued"})));await Promise.all([Policy.updateOne({_id:policyId,organizationId:p.organizationId},{$set:{status:"in_review"}}),Version.updateOne({_id:v.versionId,organizationId:p.organizationId},{$set:{status:"in_review"}})]);await audit(p,"policy.submitted","approval_workflow",String(workflow._id),{approvers:unique.length});return res.status(201).json({workflow,steps});});
router.get("/approvals",async(req:AuthRequest,res)=>{const p=req.principal!,steps=await ApprovalStep.find({organizationId:p.organizationId,approverId:p.userId,status:"pending"}).sort({createdAt:1}).lean(),items=[];for(const step of steps){const workflow=await Workflow.findOne({_id:step.workflowId,organizationId:p.organizationId}).lean() as any,policy=workflow?await Policy.findOne({_id:workflow.policyId,organizationId:p.organizationId}).select("title slug").lean() as any:null;items.push({step,workflow,policy});}return res.json({items});});
router.patch("/approvals/:id/decision",async(req:AuthRequest,res)=>{const p=req.principal!,stepId=id.parse(req.params.id),v=z.object({decision:z.enum(["approved","rejected"]),decisionNote:z.string().max(1500).default("")}).strict().parse(req.body),step=await ApprovalStep.findOneAndUpdate({_id:stepId,organizationId:p.organizationId,approverId:p.userId,status:"pending"},{$set:{status:v.decision,decisionNote:v.decisionNote,decidedAt:new Date()}},{new:true});if(!step)return res.status(404).json({error:{code:"APPROVAL_NOT_PENDING",message:"Pending approval assigned to this user was not found"}});const workflow=await Workflow.findOne({_id:step.workflowId,organizationId:p.organizationId}) as any;if(!workflow)return res.status(404).json({error:{code:"WORKFLOW_NOT_FOUND",message:"Approval workflow not found"}});if(v.decision==="rejected"){await Workflow.updateOne({_id:workflow._id,organizationId:p.organizationId},{$set:{status:"rejected",completedAt:new Date()}});await Promise.all([Policy.updateOne({_id:workflow.policyId,organizationId:p.organizationId},{$set:{status:"rejected"}}),Version.updateOne({_id:workflow.versionId,organizationId:p.organizationId},{$set:{status:"draft"}})]);}else{const next=await ApprovalStep.findOneAndUpdate({organizationId:p.organizationId,workflowId:workflow._id,status:"queued"},{$set:{status:"pending"}},{sort:{sequence:1},new:true}) as any;if(!next){await Workflow.updateOne({_id:workflow._id,organizationId:p.organizationId},{$set:{status:"approved",completedAt:new Date()}});await Version.updateOne({_id:workflow.versionId,organizationId:p.organizationId},{$set:{status:"approved",approvedAt:new Date()}});await Policy.updateOne({_id:workflow.policyId,organizationId:p.organizationId},{$set:{status:"approved",currentVersionId:workflow.versionId}});}}await audit(p,"approval.decided","approval_step",String(stepId),{decision:v.decision,workflowId:String(workflow._id)});return res.json({step,workflowStatus:(await Workflow.findById(workflow._id).select("status").lean() as any)?.status});});
router.post("/policies/:id/publish",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({effectiveAt:z.coerce.date(),nextReviewAt:z.coerce.date().optional()}).strict().parse(req.body),policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId,status:"approved"});if(!policy||!policy.currentVersionId)return res.status(409).json({error:{code:"POLICY_NOT_APPROVED",message:"Only a fully approved policy can be published"}});const version=await Version.findOneAndUpdate({_id:policy.currentVersionId,organizationId:p.organizationId,status:"approved"},{$set:{status:"published",publishedAt:new Date()}},{new:true});if(!version)return res.status(409).json({error:{code:"VERSION_NOT_APPROVED",message:"Approved version not found"}});const updated=await Policy.findOneAndUpdate({_id:policyId,organizationId:p.organizationId},{$set:{status:"published",effectiveAt:v.effectiveAt,nextReviewAt:v.nextReviewAt||null}},{new:true});await audit(p,"policy.published","policy",String(policyId),{versionId:String(version._id)});return res.json(updated);});
router.post("/policies/:id/campaigns",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({title:z.string().trim().min(3).max(180),versionId:id,dueAt:z.coerce.date(),targetTeam:z.string().max(120).default("")}).strict().parse(req.body),policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId,status:"published"}),version=await Version.findOne({_id:v.versionId,policyId,organizationId:p.organizationId,status:"published"});if(!policy||!version)return res.status(404).json({error:{code:"PUBLISHED_VERSION_REQUIRED",message:"Published policy version not found"}});const campaign=await Campaign.create({...v,organizationId:p.organizationId,policyId,createdBy:p.userId});await audit(p,"acknowledgement_campaign.created","campaign",String(campaign._id),{targetTeam:v.targetTeam});return res.status(201).json(campaign);});
router.get("/campaigns",async(req:AuthRequest,res)=>{const p=req.principal!,campaigns=await Campaign.find({organizationId:p.organizationId}).sort({createdAt:-1}).lean(),items=[];for(const campaign of campaigns){const [acknowledged,total]=await Promise.all([Acknowledgement.countDocuments({organizationId:p.organizationId,campaignId:campaign._id}),Membership.countDocuments({organizationId:p.organizationId,status:"active",...(campaign.targetTeam?{team:campaign.targetTeam}:{})})]);items.push({campaign,acknowledged,total,pending:Math.max(0,total-acknowledged)});}return res.json({items});});
router.post("/campaigns/:id/acknowledge",async(req:AuthRequest,res)=>{const p=req.principal!,campaignId=id.parse(req.params.id),v=z.object({attestationText:z.string().trim().min(5).max(1000).default("I acknowledge this policy.")}).strict().parse(req.body),campaign=await Campaign.findOne({_id:campaignId,organizationId:p.organizationId,status:"active",dueAt:{$gte:new Date()}});if(!campaign)return res.status(404).json({error:{code:"CAMPAIGN_CLOSED",message:"Active acknowledgement campaign not found"}});const membership=await Membership.findOne({organizationId:p.organizationId,userId:p.userId,status:"active"}).lean() as {team?:string}|null;if(!membership||(campaign.targetTeam&&membership.team!==campaign.targetTeam))return res.status(403).json({error:{code:"NOT_IN_AUDIENCE",message:"You are not in this campaign audience"}});const ack=await Acknowledgement.findOneAndUpdate({organizationId:p.organizationId,campaignId,userId:p.userId},{$setOnInsert:{organizationId:p.organizationId,campaignId,policyId:campaign.policyId,versionId:campaign.versionId,userId:p.userId,attestationText:v.attestationText,acknowledgedAt:new Date()}},{upsert:true,new:true});await audit(p,"policy.acknowledged","acknowledgement",String(ack._id),{campaignId:String(campaignId)});return res.status(201).json(ack);});
router.get("/policies/:id/reviews",async(req:AuthRequest,res)=>{
 const p=req.principal!,policyId=id.parse(req.params.id);
 if(!await Policy.exists({_id:policyId,organizationId:p.organizationId}))return res.status(404).json({error:{code:"POLICY_NOT_FOUND",message:"Policy not found"}});
 const items=await Review.find({organizationId:p.organizationId,policyId}).sort({dueAt:1}).lean(),results=[];
 for(const item of items){const [reviewer,version]=await Promise.all([User.findById(item.reviewerId).select("name").lean() as any,Version.findOne({_id:item.versionId,organizationId:p.organizationId,policyId}).select("versionNumber").lean() as any]);results.push({...item,reviewerName:reviewer?.name||"Workspace member",versionNumber:version?.versionNumber||null,overdue:item.status==="scheduled"&&item.dueAt.getTime()<Date.now()});}
 return res.json({items:results});
});
router.post("/policies/:id/reviews",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({dueAt:z.coerce.date(),notes:z.string().max(2000).default(""),reviewerId:id.optional()}).strict().parse(req.body);
 if(v.dueAt.getTime()<Date.now()-86400000)return res.status(400).json({error:{code:"INVALID_DUE_DATE",message:"Review due date must be current or future"}});
 const policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId,status:"published"}).select("currentVersionId").lean() as {currentVersionId:mongoose.Types.ObjectId|null}|null;
 if(!policy?.currentVersionId)return res.status(409).json({error:{code:"PUBLISHED_POLICY_REQUIRED",message:"Only a published policy with a current version can be scheduled for effectiveness review"}});
 if(!await Version.exists({_id:policy.currentVersionId,policyId,organizationId:p.organizationId,status:"published"}))return res.status(409).json({error:{code:"PUBLISHED_VERSION_REQUIRED",message:"The current published policy version could not be verified"}});
 const reviewerId=v.reviewerId||p.userId;
 if(!await Membership.exists({organizationId:p.organizationId,userId:reviewerId,status:"active"}))return res.status(400).json({error:{code:"INVALID_REVIEWER",message:"Reviewer must be an active workspace member"}});
 const review=await Review.create({organizationId:p.organizationId,policyId,versionId:policy.currentVersionId,reviewerId,dueAt:v.dueAt,notes:v.notes,createdBy:p.userId});
 await audit(p,"policy.review_scheduled","review",String(review._id),{versionId:String(policy.currentVersionId),reviewerId:String(reviewerId)});
 return res.status(201).json(review);
});
router.patch("/reviews/:id/complete",async(req:AuthRequest,res)=>{
 const p=req.principal!,reviewId=id.parse(req.params.id),v=z.object({outcome:z.enum(["retain","revise","retire"]),effectiveness:z.enum(["effective","partially_effective","ineffective"]),checklist:z.array(z.object({criterion:z.enum(["accuracy","regulatory_alignment","operational_fit","ownership","evidence_quality"]),rating:z.enum(["effective","needs_improvement","not_applicable"]),note:z.string().max(1000).default("")}).strict()).length(5),notes:z.string().trim().min(10).max(2000),followUpPlan:z.string().trim().min(20).max(3000).optional(),followUpDueAt:z.coerce.date().optional(),nextReviewAt:z.coerce.date().optional()}).strict().parse(req.body);
 const review=await Review.findOne({_id:reviewId,organizationId:p.organizationId,status:"scheduled"});
 if(!review)return res.status(404).json({error:{code:"REVIEW_NOT_SCHEDULED",message:"Scheduled review not found"}});
 const privileged=["owner","admin","policy_owner"].includes(p.role);
 if(String(review.reviewerId)!==p.userId&&!privileged)return res.status(403).json({error:{code:"REVIEWER_REQUIRED",message:"Only the assigned reviewer or a policy administrator may complete this review"}});
 const required=["accuracy","regulatory_alignment","operational_fit","ownership","evidence_quality"];
 if(new Set(v.checklist.map(x=>x.criterion)).size!==required.length||required.some(k=>!v.checklist.some(x=>x.criterion===k)))return res.status(400).json({error:{code:"INCOMPLETE_REVIEW_CHECKLIST",message:"Every effectiveness criterion must be assessed exactly once"}});
 const needsFollowUp=v.outcome==="revise"||v.effectiveness==="ineffective"||v.checklist.some(x=>x.rating==="needs_improvement");
 if(needsFollowUp&&(!v.followUpPlan||v.followUpPlan.length<20||!v.followUpDueAt||v.followUpDueAt.getTime()<Date.now()-86400000))return res.status(400).json({error:{code:"FOLLOW_UP_REQUIRED",message:"A documented follow-up plan and current or future due date are required for identified improvement needs"}});
 if(v.outcome==="retain"&&v.effectiveness==="effective"&&(!v.nextReviewAt||v.nextReviewAt.getTime()<=Date.now()))return res.status(400).json({error:{code:"NEXT_REVIEW_REQUIRED",message:"An effective retained policy requires a future next review date"}});
 if(v.outcome==="retire"&&needsFollowUp)return res.status(400).json({error:{code:"RETIREMENT_FOLLOW_UP_CONFLICT",message:"A policy marked for retirement cannot also create a corrective follow-up finding; choose revise or document retirement without improvement flags"}});
 const policy=await Policy.findOne({_id:review.policyId,organizationId:p.organizationId}).select("title ownerUserId").lean() as {title:string;ownerUserId:mongoose.Types.ObjectId}|null;
 if(!policy)return res.status(404).json({error:{code:"POLICY_NOT_FOUND",message:"Policy no longer exists"}});
 let followUpFindingId:mongoose.Types.ObjectId|undefined;
 if(needsFollowUp){const assignee=await Membership.exists({organizationId:p.organizationId,userId:policy.ownerUserId,status:"active"})?policy.ownerUserId:review.reviewerId;const finding=await Finding.create({organizationId:p.organizationId,policyId:review.policyId,versionId:review.versionId,reportedBy:p.userId,assignedTo:assignee,title:"Policy effectiveness follow-up: "+policy.title.slice(0,130),category:"documentation",severity:v.effectiveness==="ineffective"?"high":"medium",description:"The scheduled effectiveness review identified improvement work. "+v.notes,remediationPlan:v.followUpPlan,dueAt:v.followUpDueAt,status:"open"});followUpFindingId=finding._id;}
 review.status="completed";review.outcome=v.outcome;review.effectiveness=v.effectiveness;review.checklist=v.checklist;review.notes=v.notes;review.followUpPlan=v.followUpPlan||"";review.followUpDueAt=v.followUpDueAt;review.followUpFindingId=followUpFindingId;review.nextReviewAt=v.nextReviewAt;review.reviewedBy=new mongoose.Types.ObjectId(p.userId);review.completedAt=new Date();await review.save();
 if(v.outcome==="retire")await Policy.updateOne({_id:review.policyId,organizationId:p.organizationId},{$set:{status:"archived"}});
 else if(v.nextReviewAt)await Policy.updateOne({_id:review.policyId,organizationId:p.organizationId},{$set:{nextReviewAt:v.nextReviewAt}});
 await audit(p,"policy.review_completed","review",String(review._id),{outcome:v.outcome,effectiveness:v.effectiveness,followUpFindingId:followUpFindingId?String(followUpFindingId):null});
 return res.json({review,followUpFindingId:followUpFindingId?String(followUpFindingId):null});
});
router.get("/reports/review-effectiveness",permit("owner","admin","policy_owner","approver","viewer"),async(req:AuthRequest,res)=>{
 const p=req.principal!,items=await Review.find({organizationId:p.organizationId}).select("status outcome effectiveness followUpFindingId dueAt").lean(),summary={total:items.length,scheduled:0,completed:0,overdue:0,retained:0,revisionRequired:0,retired:0,effective:0,partiallyEffective:0,ineffective:0,followUps:0};
 for(const item of items){if(item.status==="scheduled")summary.scheduled++;if(item.status==="completed")summary.completed++;if(item.status==="scheduled"&&item.dueAt.getTime()<Date.now())summary.overdue++;if(item.outcome==="retain")summary.retained++;if(item.outcome==="revise")summary.revisionRequired++;if(item.outcome==="retire")summary.retired++;if(item.effectiveness==="effective")summary.effective++;if(item.effectiveness==="partially_effective")summary.partiallyEffective++;if(item.effectiveness==="ineffective")summary.ineffective++;if(item.followUpFindingId)summary.followUps++;}
 return res.json({generatedAt:new Date(),summary});
});
router.post("/policies/:id/evidence",permit("owner","admin","policy_owner","approver"),async(req:AuthRequest,res)=>{const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({versionId:id.nullable().optional(),fileName:z.string().trim().min(1).max(180),mediaType:z.string().trim().min(3).max(120),referenceUrl:z.string().url().max(2048),sha256:z.string().regex(/^[a-f0-9]{64}$/i).optional(),note:z.string().max(1200).default("")}).strict().refine(x=>{try{const u=new URL(x.referenceUrl);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}},{message:"Evidence references must be HTTPS URLs"}).parse(req.body);if(!await Policy.exists({_id:policyId,organizationId:p.organizationId}))return res.status(404).json({error:{code:"POLICY_NOT_FOUND",message:"Policy not found"}});if(v.versionId&&!await Version.exists({_id:v.versionId,organizationId:p.organizationId,policyId}))return res.status(400).json({error:{code:"INVALID_VERSION",message:"Version does not belong to this policy"}});const e=await Evidence.create({...v,organizationId:p.organizationId,policyId,versionId:v.versionId||null,createdBy:p.userId});await audit(p,"policy.evidence_added","evidence",String(e._id));return res.status(201).json(e);});

router.post("/policies/:id/exceptions",permit("owner","admin","policy_owner","approver","employee"),async(req:AuthRequest,res)=>{
 const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({versionId:id.optional(),reason:z.enum(["regulatory","operational","technical","business_continuity","other"]),justification:z.string().trim().min(20).max(3000),compensatingControls:z.string().trim().min(10).max(3000),requestedUntil:z.coerce.date()}).strict().parse(req.body);
 const policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId,status:"published"}).lean() as any;
 if(!policy||!policy.currentVersionId)return res.status(404).json({error:{code:"PUBLISHED_POLICY_REQUIRED",message:"A published policy is required to request an exception"}});
 const versionId=v.versionId||String(policy.currentVersionId),version=await Version.findOne({_id:versionId,organizationId:p.organizationId,policyId,status:"published"}).lean();
 if(!version)return res.status(400).json({error:{code:"INVALID_POLICY_VERSION",message:"The requested version must be a published version of this policy"}});
 const now=Date.now(),until=v.requestedUntil.getTime();
 if(!Number.isFinite(until)||until<=now||until>now+365*86400000)return res.status(400).json({error:{code:"INVALID_EXCEPTION_PERIOD",message:"Exception expiry must be in the future and within 365 days"}});
 const existing=await PolicyException.exists({organizationId:p.organizationId,policyId,requesterId:p.userId,status:"pending"});
 if(existing)return res.status(409).json({error:{code:"PENDING_EXCEPTION_EXISTS",message:"You already have a pending exception request for this policy"}});
 const item=await PolicyException.create({...v,organizationId:p.organizationId,policyId,versionId,requesterId:p.userId,status:"pending"});
 await audit(p,"policy.exception_requested","policy_exception",String(item._id),{policyId:String(policyId),versionId,requestedUntil:v.requestedUntil.toISOString(),reason:v.reason});
 return res.status(201).json(item);
});
router.get("/exceptions",async(req:AuthRequest,res)=>{
 const p=req.principal!,page=Math.max(1,Math.floor(Number(req.query.page)||1)),limit=Math.min(100,Math.max(1,Math.floor(Number(req.query.limit)||25))),filter:Record<string,unknown>={organizationId:p.organizationId};
 if(["pending","approved","rejected","revoked"].includes(String(req.query.status)))filter.status=req.query.status;
 if(!["owner","admin","policy_owner","approver"].includes(p.role))filter.requesterId=p.userId;
 const [items,total]=await Promise.all([PolicyException.find(filter).sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),PolicyException.countDocuments(filter)]);
 const results=[];
 for(const item of items){
  const [policy,requester]=await Promise.all([Policy.findOne({_id:item.policyId,organizationId:p.organizationId}).select("title slug").lean() as any,User.findById(item.requesterId).select("name email").lean() as any]);
  const effectiveStatus=(item.status==="approved"&&new Date(item.requestedUntil).getTime()<=Date.now())?"expired":item.status;
  results.push({...item,effectiveStatus,policyTitle:policy?.title||"Policy",requesterName:requester?.name||"Workspace member"});
 }
 return res.json({items:results,page,limit,total,pages:Math.ceil(total/limit)});
});
router.patch("/exceptions/:id/decision",permit("owner","admin","policy_owner","approver"),async(req:AuthRequest,res)=>{
 const p=req.principal!,exceptionId=id.parse(req.params.id),v=z.object({decision:z.enum(["approved","rejected"]),decisionNote:z.string().trim().min(5).max(2000)}).strict().parse(req.body);
 const item=await PolicyException.findOne({_id:exceptionId,organizationId:p.organizationId,status:"pending"});
 if(!item)return res.status(404).json({error:{code:"EXCEPTION_NOT_PENDING",message:"Pending exception request not found"}});
 if(String(item.requesterId)===p.userId)return res.status(403).json({error:{code:"SELF_REVIEW_NOT_ALLOWED",message:"You cannot decide your own exception request"}});
 if(item.requestedUntil.getTime()<=Date.now())return res.status(409).json({error:{code:"EXCEPTION_PERIOD_ELAPSED",message:"The requested exception period has already elapsed"}});
 item.status=v.decision;item.reviewerId=new mongoose.Types.ObjectId(p.userId);item.decisionNote=v.decisionNote;item.decidedAt=new Date();await item.save();
 await audit(p,"policy.exception_decided","policy_exception",String(item._id),{decision:v.decision,requesterId:String(item.requesterId),policyId:String(item.policyId)});
 return res.json(item);
});
router.patch("/exceptions/:id/revoke",async(req:AuthRequest,res)=>{
 const p=req.principal!,exceptionId=id.parse(req.params.id),v=z.object({note:z.string().trim().min(5).max(1000)}).strict().parse(req.body);
 const item=await PolicyException.findOne({_id:exceptionId,organizationId:p.organizationId,status:{$in:["pending","approved"]}});
 if(!item)return res.status(404).json({error:{code:"EXCEPTION_NOT_ACTIVE",message:"Active exception request not found"}});
 const privileged=["owner","admin","policy_owner"].includes(p.role);
 if(item.status==="approved"&&!privileged)return res.status(403).json({error:{code:"FORBIDDEN",message:"Only workspace policy administrators can revoke an approved exception"}});
 if(item.status==="pending"&&String(item.requesterId)!==p.userId&&!privileged)return res.status(403).json({error:{code:"FORBIDDEN",message:"Only the requester or a workspace policy administrator can withdraw a pending request"}});
 item.status="revoked";item.revokedAt=new Date();item.revocationNote=v.note;await item.save();
 await audit(p,"policy.exception_revoked","policy_exception",String(item._id),{previousStatus:item.status,policyId:String(item.policyId)});
 return res.json(item);
});
router.get("/exceptions.csv",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const items=await PolicyException.find({organizationId:req.principal!.organizationId}).sort({createdAt:-1}).limit(5000).lean();
 const cell=(value:unknown)=>'"'+String(value??"").replace(/"/g,'""')+'"';
 const rows=[["Policy ID","Version ID","Requester ID","Reason","Justification","Compensating controls","Requested until","Status","Reviewer ID","Decision note","Created at"],...items.map(x=>[x.policyId,x.versionId,x.requesterId,x.reason,x.justification,x.compensatingControls,x.requestedUntil,x.status,x.reviewerId,x.decisionNote,x.createdAt])];
 res.setHeader("Content-Type","text/csv; charset=utf-8");res.setHeader("Content-Disposition",'attachment; filename="policyflow-exceptions.csv"');
 return res.send("\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n"));
});

router.post("/policies/:id/findings",permit("owner","admin","policy_owner","approver","employee"),async(req:AuthRequest,res)=>{
 const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({versionId:id.nullable().optional(),assignedTo:id.optional(),title:z.string().trim().min(4).max(180),category:z.enum(["control_gap","documentation","access","training","process","technical","other"]),severity:z.enum(["low","medium","high","critical"]),description:z.string().trim().min(20).max(4000),remediationPlan:z.string().trim().min(10).max(3000),dueAt:z.coerce.date()}).strict().parse(req.body);
 const policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId}).select("_id").lean();
 if(!policy)return res.status(404).json({error:{code:"POLICY_NOT_FOUND",message:"Policy not found in this workspace"}});
 if(v.versionId&&!await Version.exists({_id:v.versionId,organizationId:p.organizationId,policyId}))return res.status(400).json({error:{code:"INVALID_POLICY_VERSION",message:"Version does not belong to this policy"}});
 if(v.dueAt.getTime()<new Date(new Date().toDateString()).getTime())return res.status(400).json({error:{code:"INVALID_DUE_DATE",message:"Remediation due date cannot be in the past"}});
 const assignedTo=v.assignedTo||p.userId;
 if(assignedTo!==p.userId&&!["owner","admin","policy_owner"].includes(p.role))return res.status(403).json({error:{code:"ASSIGNMENT_FORBIDDEN",message:"Only policy administrators may assign findings to another member"}});
 if(!await Membership.exists({organizationId:p.organizationId,userId:assignedTo,status:"active"}))return res.status(400).json({error:{code:"INVALID_ASSIGNEE",message:"Assignee must be an active workspace member"}});
 const item=await Finding.create({...v,organizationId:p.organizationId,policyId,reportedBy:p.userId,assignedTo,status:"open"});
 await audit(p,"policy.finding_reported","policy_finding",String(item._id),{policyId:String(policyId),severity:v.severity,assignedTo});
 return res.status(201).json(item);
});
router.get("/findings",async(req:AuthRequest,res)=>{
 const p=req.principal!,page=Math.max(1,Math.floor(Number(req.query.page)||1)),limit=Math.min(100,Math.max(1,Math.floor(Number(req.query.limit)||25))),filter:Record<string,unknown>={organizationId:p.organizationId};
 if(!["owner","admin","policy_owner","approver"].includes(p.role))filter.$or=[{reportedBy:p.userId},{assignedTo:p.userId}];
 if(["open","in_progress","risk_accepted","resolved","closed"].includes(String(req.query.status)))filter.status=req.query.status;
 if(["low","medium","high","critical"].includes(String(req.query.severity)))filter.severity=req.query.severity;
 if(typeof req.query.policyId==="string"&&/^[a-f\d]{24}$/i.test(req.query.policyId))filter.policyId=req.query.policyId;
 const [items,total]=await Promise.all([Finding.find(filter).sort({severity:-1,dueAt:1,createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),Finding.countDocuments(filter)]);
 const results=[];
 for(const item of items){const [policy,assignee]=await Promise.all([Policy.findOne({_id:item.policyId,organizationId:p.organizationId}).select("title slug").lean() as any,User.findById(item.assignedTo).select("name email").lean() as any]);const reporter=await User.findById(item.reportedBy).select("name").lean() as any;results.push({...item,policyTitle:policy?.title||"Policy",assigneeName:assignee?.name||"Workspace member",reporterName:reporter?.name||"Workspace member",overdue:item.status!=="closed"&&item.status!=="resolved"&&item.dueAt.getTime()<Date.now()});}
 return res.json({items:results,page,limit,total,pages:Math.ceil(total/limit)});
});
router.patch("/findings/:id/assign",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const p=req.principal!,findingId=id.parse(req.params.id),v=z.object({assignedTo:id}).strict().parse(req.body);
 if(!await Membership.exists({organizationId:p.organizationId,userId:v.assignedTo,status:"active"}))return res.status(400).json({error:{code:"INVALID_ASSIGNEE",message:"Assignee must be an active workspace member"}});
 const item=await Finding.findOneAndUpdate({_id:findingId,organizationId:p.organizationId,status:{$in:["open","in_progress"]}},{$set:{assignedTo:v.assignedTo}},{new:true});
 if(!item)return res.status(404).json({error:{code:"FINDING_NOT_ASSIGNABLE",message:"Open or in-progress finding not found"}});
 await audit(p,"policy.finding_assigned","policy_finding",String(item._id),{assignedTo:v.assignedTo});
 return res.json(item);
});
router.patch("/findings/:id/action",async(req:AuthRequest,res)=>{
 const p=req.principal!,findingId=id.parse(req.params.id),v=z.object({action:z.enum(["start","accept_risk","resolve","close","reopen"]),note:z.string().trim().max(2000).optional(),evidenceUrl:z.string().url().max(2048).optional()}).strict().parse(req.body);
 const item=await Finding.findOne({_id:findingId,organizationId:p.organizationId});
 if(!item)return res.status(404).json({error:{code:"FINDING_NOT_FOUND",message:"Finding not found"}});
 const privileged=["owner","admin","policy_owner"].includes(p.role),assignee=String(item.assignedTo)===p.userId;
 if(v.action==="start"){
  if(item.status!=="open"||(!assignee&&!privileged))return res.status(403).json({error:{code:"FINDING_ACTION_FORBIDDEN",message:"Only the assigned owner or a policy administrator can start an open finding"}});
  item.status="in_progress";
 }else if(v.action==="accept_risk"){
  if(!privileged||!["open","in_progress"].includes(item.status)||!v.note||v.note.length<10)return res.status(403).json({error:{code:"RISK_ACCEPTANCE_FORBIDDEN",message:"A policy administrator must provide a documented risk-acceptance rationale"}});
  item.status="risk_accepted";item.riskAcceptanceNote=v.note;
 }else if(v.action==="resolve"){
  if(!assignee&&!privileged)return res.status(403).json({error:{code:"FINDING_ACTION_FORBIDDEN",message:"Only the assigned owner or a policy administrator can resolve this finding"}});
  if(item.status!=="in_progress"||!v.note||v.note.length<10||!v.evidenceUrl)return res.status(400).json({error:{code:"RESOLUTION_EVIDENCE_REQUIRED",message:"Resolution requires an in-progress finding, a note and an HTTPS evidence URL"}});
  try{const u=new URL(v.evidenceUrl);if(u.protocol!=="https:"||u.username||u.password)throw new Error("invalid");}catch{return res.status(400).json({error:{code:"INVALID_EVIDENCE_URL",message:"Resolution evidence must be a valid HTTPS URL"}});}
  item.status="resolved";item.resolutionNote=v.note;item.resolutionEvidenceUrl=v.evidenceUrl;item.resolvedBy=new mongoose.Types.ObjectId(p.userId);item.resolvedAt=new Date();
 }else if(v.action==="close"){
  if(!privileged||item.status!=="resolved")return res.status(403).json({error:{code:"FINDING_CLOSE_FORBIDDEN",message:"Only a policy administrator can close a resolved finding"}});
  item.status="closed";item.closedBy=new mongoose.Types.ObjectId(p.userId);item.closedAt=new Date();
 }else{
  if(!privileged||!["resolved","risk_accepted"].includes(item.status)||!v.note||v.note.length<5)return res.status(403).json({error:{code:"FINDING_REOPEN_FORBIDDEN",message:"A policy administrator must provide a reason to reopen a resolved or risk-accepted finding"}});
  item.status="open";item.reopenedNote=v.note;item.resolutionNote="";item.resolutionEvidenceUrl="";item.resolvedBy=undefined;item.resolvedAt=undefined;item.riskAcceptanceNote="";
 }
 await item.save();await audit(p,"policy.finding_"+v.action,"policy_finding",String(item._id),{previousStatus:({start:"open",accept_risk:"open_or_in_progress",resolve:"in_progress",close:"resolved",reopen:"resolved_or_risk_accepted"} as Record<string,string>)[v.action],status:item.status,note:v.note||""});
 return res.json(item);
});
router.get("/findings.csv",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const items=await Finding.find({organizationId:req.principal!.organizationId}).sort({createdAt:-1}).limit(5000).lean();
 const cell=(value:unknown)=>{const raw=String(value??"");const safe=/^[=+@\-\t\r]/.test(raw)?"'"+raw:raw;return '"'+safe.replace(/"/g,'""')+'"';};
 const rows=[["Finding ID","Policy ID","Title","Category","Severity","Status","Reporter ID","Assignee ID","Due at","Description","Remediation plan","Resolution note","Evidence URL","Created at"],...items.map(x=>[x._id,x.policyId,x.title,x.category,x.severity,x.status,x.reportedBy,x.assignedTo,x.dueAt,x.description,x.remediationPlan,x.resolutionNote,x.resolutionEvidenceUrl,x.createdAt])];
 res.setHeader("Content-Type","text/csv; charset=utf-8");res.setHeader("Content-Disposition",'attachment; filename="policyflow-findings.csv"');
 return res.send("\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n"));
});

router.post("/policies/:id/control-mappings",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({framework:z.enum(["ISO_27001_2022","NIST_CSF_2_0","SOC_2","HIPAA","GDPR","CIS_CONTROLS_V8","CUSTOM"]),frameworkLabel:z.string().trim().min(2).max(120),controlReference:z.string().trim().min(1).max(100),controlTitle:z.string().trim().min(3).max(180),mappingType:z.enum(["primary","supporting"]).default("primary"),coverageStatus:z.enum(["mapped","needs_review","not_applicable"]).default("needs_review"),rationale:z.string().trim().min(10).max(2500),ownerId:id.optional(),evidenceReferenceIds:z.array(id).max(30).default([])}).strict().parse(req.body);
 const canonicalLabels:Record<string,string>={ISO_27001_2022:"ISO/IEC 27001:2022",NIST_CSF_2_0:"NIST Cybersecurity Framework 2.0",SOC_2:"SOC 2 Trust Services Criteria",HIPAA:"HIPAA Security Rule",GDPR:"General Data Protection Regulation",CIS_CONTROLS_V8:"CIS Critical Security Controls v8"};
 if(v.framework!=="CUSTOM"&&v.frameworkLabel!==canonicalLabels[v.framework])return res.status(400).json({error:{code:"INVALID_FRAMEWORK_LABEL",message:"Framework label must match the selected framework"}});
 if(!await Policy.exists({_id:policyId,organizationId:p.organizationId}))return res.status(404).json({error:{code:"POLICY_NOT_FOUND",message:"Policy not found in this workspace"}});
 const ownerId=v.ownerId||p.userId;
 if(!await Membership.exists({organizationId:p.organizationId,userId:ownerId,status:"active"}))return res.status(400).json({error:{code:"INVALID_MAPPING_OWNER",message:"Mapping owner must be an active workspace member"}});
 const evidenceIds=[...new Set(v.evidenceReferenceIds)];
 if(evidenceIds.length!==v.evidenceReferenceIds.length)return res.status(400).json({error:{code:"DUPLICATE_EVIDENCE_REFERENCE",message:"Evidence references must be unique"}});
 if(evidenceIds.length&&await Evidence.countDocuments({_id:{$in:evidenceIds},organizationId:p.organizationId,policyId})!==evidenceIds.length)return res.status(400).json({error:{code:"INVALID_EVIDENCE_REFERENCE",message:"Every evidence reference must belong to this policy and workspace"}});
 const mapping=await ControlMapping.create({...v,organizationId:p.organizationId,policyId,ownerId,evidenceReferenceIds:evidenceIds,createdBy:p.userId,updatedBy:p.userId});
 await audit(p,"policy.control_mapping_created","control_mapping",String(mapping._id),{framework:v.framework,controlReference:v.controlReference,coverageStatus:v.coverageStatus});
 return res.status(201).json(mapping);
});
router.get("/control-mappings",async(req:AuthRequest,res)=>{
 const p=req.principal!,page=Math.max(1,Math.floor(Number(req.query.page)||1)),limit=Math.min(100,Math.max(1,Math.floor(Number(req.query.limit)||25))),filter:Record<string,unknown>={organizationId:p.organizationId};
 if(["ISO_27001_2022","NIST_CSF_2_0","SOC_2","HIPAA","GDPR","CIS_CONTROLS_V8","CUSTOM"].includes(String(req.query.framework)))filter.framework=req.query.framework;
 if(["mapped","needs_review","not_applicable","retired"].includes(String(req.query.coverageStatus)))filter.coverageStatus=req.query.coverageStatus;
 if(typeof req.query.policyId==="string"&&/^[a-f\d]{24}$/i.test(req.query.policyId))filter.policyId=req.query.policyId;
 if(!["owner","admin","policy_owner","approver","viewer"].includes(p.role))filter.ownerId=p.userId;
 const [items,total]=await Promise.all([ControlMapping.find(filter).sort({framework:1,controlReference:1}).skip((page-1)*limit).limit(limit).lean(),ControlMapping.countDocuments(filter)]);
 const results=[];
 for(const item of items){const [policy,owner]=await Promise.all([Policy.findOne({_id:item.policyId,organizationId:p.organizationId}).select("title slug").lean() as any,User.findById(item.ownerId).select("name email").lean() as any]);results.push({...item,policyTitle:policy?.title||"Policy",ownerName:owner?.name||"Workspace member"});}
 return res.json({items:results,page,limit,total,pages:Math.ceil(total/limit)});
});
router.patch("/control-mappings/:id",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const p=req.principal!,mappingId=id.parse(req.params.id),v=z.object({mappingType:z.enum(["primary","supporting"]).optional(),coverageStatus:z.enum(["mapped","needs_review","not_applicable","retired"]).optional(),rationale:z.string().trim().min(10).max(2500).optional(),ownerId:id.optional(),evidenceReferenceIds:z.array(id).max(30).optional()}).strict().refine(x=>Object.keys(x).length>0,{message:"At least one mapping field is required"}).parse(req.body);
 const current=await ControlMapping.findOne({_id:mappingId,organizationId:p.organizationId});
 if(!current)return res.status(404).json({error:{code:"CONTROL_MAPPING_NOT_FOUND",message:"Control mapping not found"}});
 if(v.ownerId&&!await Membership.exists({organizationId:p.organizationId,userId:v.ownerId,status:"active"}))return res.status(400).json({error:{code:"INVALID_MAPPING_OWNER",message:"Mapping owner must be an active workspace member"}});
 if(v.evidenceReferenceIds){const ids=[...new Set(v.evidenceReferenceIds)];if(ids.length!==v.evidenceReferenceIds.length)return res.status(400).json({error:{code:"DUPLICATE_EVIDENCE_REFERENCE",message:"Evidence references must be unique"}});if(ids.length&&await Evidence.countDocuments({_id:{$in:ids},organizationId:p.organizationId,policyId:current.policyId})!==ids.length)return res.status(400).json({error:{code:"INVALID_EVIDENCE_REFERENCE",message:"Evidence references must belong to the mapped policy and workspace"}});}
 const mapping=await ControlMapping.findOneAndUpdate({_id:mappingId,organizationId:p.organizationId},{$set:{...v,updatedBy:p.userId}},{new:true,runValidators:true});
 await audit(p,"policy.control_mapping_updated","control_mapping",String(mappingId),{changes:Object.keys(v),coverageStatus:mapping?.coverageStatus});
 return res.json(mapping);
});
router.get("/reports/control-coverage",permit("owner","admin","policy_owner","approver","viewer"),async(req:AuthRequest,res)=>{
 const organizationId=new mongoose.Types.ObjectId(req.principal!.organizationId);
 const groups=await ControlMapping.aggregate([{$match:{organizationId,coverageStatus:{$ne:"retired"}}},{$group:{_id:{framework:"$framework",frameworkLabel:"$frameworkLabel",status:"$coverageStatus"},count:{$sum:1}}},{$sort:{"_id.framework":1,"_id.status":1}}]);
 const summary=new Map<string,{framework:string;frameworkLabel:string;total:number;mapped:number;needsReview:number;notApplicable:number}>();
 for(const item of groups){const key=item._id.framework;const current=summary.get(key)||{framework:key,frameworkLabel:item._id.frameworkLabel,total:0,mapped:0,needsReview:0,notApplicable:0};current.total+=item.count;if(item._id.status==="mapped")current.mapped+=item.count;if(item._id.status==="needs_review")current.needsReview+=item.count;if(item._id.status==="not_applicable")current.notApplicable+=item.count;summary.set(key,current);}
 const frameworks=[...summary.values()].map(x=>({...x,coveragePercent:x.total?Math.round(x.mapped/x.total*100):0}));
 return res.json({generatedAt:new Date(),totalMappings:frameworks.reduce((n,x)=>n+x.total,0),frameworks});
});
router.get("/control-mappings.csv",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const items=await ControlMapping.find({organizationId:req.principal!.organizationId}).sort({framework:1,controlReference:1}).limit(5000).lean();
 const cell=(value:unknown)=>{const raw=String(value??"");const safe=/^[=+@\-\t\r]/.test(raw)?"'"+raw:raw;return '"'+safe.replace(/"/g,'""')+'"';};
 const rows=[["Policy ID","Framework","Framework label","Control reference","Control title","Mapping type","Coverage status","Owner ID","Evidence reference IDs","Rationale","Updated at"],...items.map(x=>[x.policyId,x.framework,x.frameworkLabel,x.controlReference,x.controlTitle,x.mappingType,x.coverageStatus,x.ownerId,(x.evidenceReferenceIds||[]).join(";"),x.rationale,x.updatedAt])];
 res.setHeader("Content-Type","text/csv; charset=utf-8");res.setHeader("Content-Disposition",'attachment; filename="policyflow-control-mappings.csv"');
 return res.send("\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n"));
});

router.post("/policies/:id/change-impact",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const p=req.principal!,policyId=id.parse(req.params.id),v=z.object({versionId:id,title:z.string().trim().min(4).max(180),impactLevel:z.enum(["low","moderate","high","critical"]),impactedTeams:z.array(z.string().trim().min(1).max(120)).min(1).max(20),requiredActions:z.string().trim().min(10).max(3000),communicationChannel:z.enum(["email","intranet","team_meeting","training","other"]),communicationPlan:z.string().trim().min(10).max(2500),plannedAt:z.coerce.date(),dueAt:z.coerce.date(),ownerId:id.optional()}).strict().parse(req.body);
 const policy=await Policy.findOne({_id:policyId,organizationId:p.organizationId}).select("_id").lean();
 if(!policy)return res.status(404).json({error:{code:"POLICY_NOT_FOUND",message:"Policy not found in this workspace"}});
 const version=await Version.findOne({_id:v.versionId,policyId,organizationId:p.organizationId}).select("_id status").lean() as {status:string}|null;
 if(!version||version.status==="superseded")return res.status(400).json({error:{code:"INVALID_POLICY_VERSION",message:"Choose a current version belonging to this policy"}});
 const teams=[...new Set(v.impactedTeams)];
 if(teams.length!==v.impactedTeams.length)return res.status(400).json({error:{code:"DUPLICATE_IMPACT_TEAM",message:"Impacted teams must be unique"}});
 if(teams.includes("*")&&teams.length!==1)return res.status(400).json({error:{code:"INVALID_IMPACT_AUDIENCE",message:"All workspace cannot be combined with individual teams"}});
 if(!teams.includes("*")){const known=await Membership.distinct("team",{organizationId:p.organizationId,status:"active",team:{$in:teams}});if(known.length!==teams.length)return res.status(400).json({error:{code:"INVALID_IMPACT_TEAM",message:"Every impacted team must have an active workspace member"}});}
 if(v.plannedAt.getTime()<new Date(new Date().toDateString()).getTime()||v.dueAt.getTime()<=v.plannedAt.getTime())return res.status(400).json({error:{code:"INVALID_IMPACT_DATES",message:"Plan date must be today or later and the due date must follow the plan date"}});
 const ownerId=v.ownerId||p.userId;
 if(!await Membership.exists({organizationId:p.organizationId,userId:ownerId,status:"active"}))return res.status(400).json({error:{code:"INVALID_IMPACT_OWNER",message:"Plan owner must be an active workspace member"}});
 const item=await ChangeImpactPlan.create({...v,organizationId:p.organizationId,policyId,impactedTeams:teams,ownerId,createdBy:p.userId,updatedBy:p.userId,status:"draft"});
 await audit(p,"policy.change_impact_created","change_impact_plan",String(item._id),{policyId:String(policyId),versionId:v.versionId,impactLevel:v.impactLevel,teams});
 return res.status(201).json(item);
});
router.get("/change-impact",async(req:AuthRequest,res)=>{
 const p=req.principal!,page=Math.max(1,Math.floor(Number(req.query.page)||1)),limit=Math.min(100,Math.max(1,Math.floor(Number(req.query.limit)||25))),filter:Record<string,unknown>={organizationId:p.organizationId};
 if(!["owner","admin","policy_owner","approver","viewer"].includes(p.role))filter.ownerId=p.userId;
 if(["draft","planned","in_progress","completed","cancelled"].includes(String(req.query.status)))filter.status=req.query.status;
 if(["low","moderate","high","critical"].includes(String(req.query.impactLevel)))filter.impactLevel=req.query.impactLevel;
 if(typeof req.query.policyId==="string"&&/^[a-f\d]{24}$/i.test(req.query.policyId))filter.policyId=req.query.policyId;
 const [items,total]=await Promise.all([ChangeImpactPlan.find(filter).sort({dueAt:1,createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),ChangeImpactPlan.countDocuments(filter)]);
 const results=[];
 for(const item of items){const [policy,version,owner]=await Promise.all([Policy.findOne({_id:item.policyId,organizationId:p.organizationId}).select("title").lean() as any,Version.findOne({_id:item.versionId,organizationId:p.organizationId,policyId:item.policyId}).select("versionNumber").lean() as any,User.findById(item.ownerId).select("name").lean() as any]);results.push({...item,policyTitle:policy?.title||"Policy",versionNumber:version?.versionNumber||null,ownerName:owner?.name||"Workspace member",overdue:!["completed","cancelled"].includes(item.status)&&item.dueAt.getTime()<Date.now()});}
 return res.json({items:results,page,limit,total,pages:Math.ceil(total/limit)});
});
router.patch("/change-impact/:id/action",async(req:AuthRequest,res)=>{
 const p=req.principal!,planId=id.parse(req.params.id),v=z.object({action:z.enum(["plan","start","complete","cancel"]),note:z.string().trim().max(2000).optional()}).strict().parse(req.body);
 const item=await ChangeImpactPlan.findOne({_id:planId,organizationId:p.organizationId});
 if(!item)return res.status(404).json({error:{code:"CHANGE_IMPACT_NOT_FOUND",message:"Change impact plan not found"}});
 const privileged=["owner","admin","policy_owner"].includes(p.role),owner=String(item.ownerId)===p.userId;
 if(!privileged&&!owner)return res.status(403).json({error:{code:"CHANGE_IMPACT_ACTION_FORBIDDEN",message:"Only the plan owner or a policy administrator may update this plan"}});
 if(v.action==="plan"){if(item.status!=="draft"||!v.note||v.note.length<10)return res.status(400).json({error:{code:"CHANGE_IMPACT_PLAN_NOTE_REQUIRED",message:"A draft plan needs a communication confirmation note before planning"}});item.status="planned";item.communicationNote=v.note;}
 else if(v.action==="start"){if(item.status!=="planned")return res.status(409).json({error:{code:"INVALID_CHANGE_IMPACT_STATE",message:"Only a planned impact plan can be started"}});item.status="in_progress";}
 else if(v.action==="complete"){if(item.status!=="in_progress"||!v.note||v.note.length<10)return res.status(400).json({error:{code:"CHANGE_IMPACT_COMPLETION_REQUIRED",message:"An in-progress plan requires a completion note"}});item.status="completed";item.completionNote=v.note;item.completedAt=new Date();}
 else{if(!privileged||!["draft","planned","in_progress"].includes(item.status)||!v.note||v.note.length<5)return res.status(403).json({error:{code:"CHANGE_IMPACT_CANCEL_FORBIDDEN",message:"Only a policy administrator can cancel an open plan with a reason"}});item.status="cancelled";item.completionNote=v.note;}
 item.updatedBy=new mongoose.Types.ObjectId(p.userId);
 await item.save();await audit(p,"policy.change_impact_"+v.action,"change_impact_plan",String(item._id),{previousStatus:({plan:"draft",start:"planned",complete:"in_progress",cancel:"open"} as Record<string,string>)[v.action],status:item.status,note:v.note||""});
 return res.json(item);
});
router.get("/reports/change-impact",permit("owner","admin","policy_owner","approver","viewer"),async(req:AuthRequest,res)=>{
 const organizationId=new mongoose.Types.ObjectId(req.principal!.organizationId),items=await ChangeImpactPlan.find({organizationId}).select("status impactLevel dueAt").lean(),summary={total:items.length,draft:0,planned:0,inProgress:0,completed:0,cancelled:0,overdue:0,highOrCritical:0};
 for(const item of items){if(item.status==="draft")summary.draft++;else if(item.status==="planned")summary.planned++;else if(item.status==="in_progress")summary.inProgress++;else if(item.status==="completed")summary.completed++;else if(item.status==="cancelled")summary.cancelled++;if(!["completed","cancelled"].includes(item.status)&&item.dueAt.getTime()<Date.now())summary.overdue++;if(["high","critical"].includes(item.impactLevel))summary.highOrCritical++;}
 return res.json({generatedAt:new Date(),summary});
});
router.get("/change-impact.csv",permit("owner","admin","policy_owner"),async(req:AuthRequest,res)=>{
 const items=await ChangeImpactPlan.find({organizationId:req.principal!.organizationId}).sort({dueAt:1}).limit(5000).lean();
 const cell=(value:unknown)=>{const raw=String(value??"");const safe=/^[=+@\-\t\r]/.test(raw)?"'"+raw:raw;return '"'+safe.replace(/"/g,'""')+'"';};
 const rows=[["Policy ID","Version ID","Title","Impact level","Impacted teams","Required actions","Communication channel","Communication plan","Plan date","Due date","Owner ID","Status","Communication note","Completion note"],...items.map(x=>[x.policyId,x.versionId,x.title,x.impactLevel,(x.impactedTeams||[]).join(";"),x.requiredActions,x.communicationChannel,x.communicationPlan,x.plannedAt,x.dueAt,x.ownerId,x.status,x.communicationNote,x.completionNote])];
 res.setHeader("Content-Type","text/csv; charset=utf-8");res.setHeader("Content-Disposition",'attachment; filename="policyflow-change-impact.csv"');
 return res.send("\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n"));
});
router.post("/assurance-packs",permit("owner","admin"),async(req:AuthRequest,res)=>{
 const p=req.principal!,v=z.object({label:z.string().trim().min(3).max(100)}).strict().parse(req.body),organizationId=new mongoose.Types.ObjectId(p.organizationId);
 const organization=await Organization.findById(organizationId).select("name").lean() as {name:string}|null;
 if(!organization)return res.status(404).json({error:{code:"WORKSPACE_NOT_FOUND",message:"Workspace not found"}});
 const collections=[["policies",Policy],["policyVersions",Version],["approvalWorkflows",Workflow],["approvalSteps",ApprovalStep],["acknowledgementCampaigns",Campaign],["acknowledgements",Acknowledgement],["reviewSchedules",Review],["evidenceReferences",Evidence],["exceptionRequests",PolicyException],["findings",Finding],["controlMappings",ControlMapping],["changeImpactPlans",ChangeImpactPlan],["workspaceMemberships",Membership],["auditEvents",Audit]] as const;
 const countEntries=await Promise.all(collections.map(async([key,Collection])=>[key,await Collection.countDocuments({organizationId})] as const));
 const recordCounts=Object.fromEntries(countEntries) as Record<string,number>,totalRecords=Object.values(recordCounts).reduce((sum,count)=>sum+count,0);
 if(totalRecords>10000||Object.values(recordCounts).some(count=>count>5000))return res.status(413).json({error:{code:"ASSURANCE_PACK_LIMIT_EXCEEDED",message:"This workspace exceeds the assurance-pack snapshot limit (10,000 total records or 5,000 in one dataset). Narrow or archive the source records before creating a complete pack.",recordCounts}});
 const [policies,policyVersions,approvalWorkflows,approvalSteps,acknowledgementCampaigns,acknowledgements,reviewSchedules,evidenceReferences,exceptionRequests,findings,controlMappings,changeImpactPlans,workspaceMemberships,auditEvents,user,]=await Promise.all([
  Policy.find({organizationId}).sort({_id:1}).lean(),Version.find({organizationId}).sort({_id:1}).lean(),Workflow.find({organizationId}).sort({_id:1}).lean(),ApprovalStep.find({organizationId}).sort({_id:1}).lean(),Campaign.find({organizationId}).sort({_id:1}).lean(),Acknowledgement.find({organizationId}).sort({_id:1}).lean(),Review.find({organizationId}).sort({_id:1}).lean(),Evidence.find({organizationId}).sort({_id:1}).lean(),PolicyException.find({organizationId}).sort({_id:1}).lean(),Finding.find({organizationId}).sort({_id:1}).lean(),ControlMapping.find({organizationId}).sort({_id:1}).lean(),ChangeImpactPlan.find({organizationId}).sort({_id:1}).lean(),Membership.find({organizationId}).sort({_id:1}).lean(),Audit.find({organizationId}).sort({_id:1}).lean(),User.findById(p.userId).select("name email").lean()
 ]);
 const memberUsers=await User.find({_id:{$in:workspaceMemberships.map((m:any)=>m.userId)}}).select("name email").lean(),userMap=new Map(memberUsers.map((u:any)=>[String(u._id),{id:String(u._id),name:u.name,email:u.email}]));
 const memberRecords=workspaceMemberships.map((membership:any)=>({membership,user:userMap.get(String(membership.userId))||null}));
 const datasets={policies,policyVersions,approvalWorkflows,approvalSteps,acknowledgementCampaigns,acknowledgements,reviewSchedules,evidenceReferences,exceptionRequests,findings,controlMappings,changeImpactPlans,workspaceMemberships:memberRecords,auditEvents};
 const generatedAt=new Date(),organizationInfo={id:String(organizationId),name:organization.name},generatedBy={id:p.userId,name:(user as any)?.name||"Workspace administrator",email:(user as any)?.email||""};
 const canonical={format:"policyflow-assurance-pack/v1",generatedAt,organization:organizationInfo,generatedBy,recordCounts,datasets},serialized=JSON.stringify(canonical),byteLength=Buffer.byteLength(serialized,"utf8");
 if(byteLength>10*1024*1024)return res.status(413).json({error:{code:"ASSURANCE_PACK_SIZE_LIMIT",message:"The complete assurance snapshot exceeds the 10 MB package limit. No partial package was saved.",byteLength}});
 const snapshotHash=createHash("sha256").update(serialized).digest("hex"),manifest={format:canonical.format,generatedAt,organization:organizationInfo,generatedBy,recordCounts,sha256:snapshotHash,byteLength};
 const pack=await AssurancePack.create({organizationId,label:v.label,createdBy:p.userId,generatedAt,snapshotHash,manifest,recordCounts,datasets});
 await audit(p,"governance.assurance_pack_created","assurance_pack",String(pack._id),{sha256:snapshotHash,recordCounts,totalRecords,byteLength});
 return res.status(201).json({id:String(pack._id),label:pack.label,generatedAt,recordCounts,sha256:snapshotHash,byteLength});
});
router.get("/assurance-packs",permit("owner","admin"),async(req:AuthRequest,res)=>{
 const items=await AssurancePack.find({organizationId:req.principal!.organizationId}).select("label generatedAt snapshotHash recordCounts createdBy createdAt").sort({createdAt:-1}).limit(50).lean();
 return res.json({items:items.map((item:any)=>({...item,_id:String(item._id)}))});
});
router.get("/assurance-packs/:id/download",permit("owner","admin"),async(req:AuthRequest,res)=>{
 const pack=await AssurancePack.findOne({_id:id.parse(req.params.id),organizationId:req.principal!.organizationId}).lean() as any;
 if(!pack)return res.status(404).json({error:{code:"ASSURANCE_PACK_NOT_FOUND",message:"Assurance pack not found"}});
 const canonical={format:pack.manifest.format,generatedAt:pack.manifest.generatedAt,organization:pack.manifest.organization,generatedBy:pack.manifest.generatedBy,recordCounts:pack.recordCounts,datasets:pack.datasets};
 const actualHash=createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
 if(actualHash!==pack.snapshotHash||actualHash!==pack.manifest.sha256)return res.status(409).json({error:{code:"ASSURANCE_PACK_INTEGRITY_FAILED",message:"Stored assurance snapshot failed its SHA-256 integrity check and cannot be exported."}});
 return res.json({manifest:{...pack.manifest,integrityVerified:true},datasets:pack.datasets});
});
router.get("/audit",permit("owner","admin"),async(req:AuthRequest,res)=>{const p=req.principal!,page=Math.max(1,Number(req.query.page)||1),[items,total]=await Promise.all([Audit.find({organizationId:p.organizationId}).sort({createdAt:-1}).skip((page-1)*25).limit(25).lean(),Audit.countDocuments({organizationId:p.organizationId})]);return res.json({items,page,total,pages:Math.ceil(total/25)});});

router.get("/reports/overview",permit("owner","admin","policy_owner","viewer"),async(req:AuthRequest,res)=>{
 const organizationId=new mongoose.Types.ObjectId(req.principal!.organizationId),now=new Date(),horizon=new Date(now.getTime()+30*86400000);
 const [statusBreakdown,campaigns,reviews]=await Promise.all([
  Policy.aggregate([{$match:{organizationId}},{$group:{_id:"$status",count:{$sum:1}}},{$sort:{_id:1}}]),
  Campaign.find({organizationId,status:"active"}).sort({dueAt:1}).limit(50).lean(),
  Review.find({organizationId,status:"scheduled",dueAt:{$gte:now,$lte:horizon}}).sort({dueAt:1}).limit(100).lean()
 ]);
 const campaignProgress=await Promise.all(campaigns.map(async c=>{
  const [acknowledged,total]=await Promise.all([
   Acknowledgement.countDocuments({organizationId,campaignId:c._id}),
   Membership.countDocuments({organizationId,status:"active",...(c.targetTeam?{team:c.targetTeam}:{})})
  ]);
  return {id:String(c._id),title:c.title,targetTeam:c.targetTeam||"All teams",dueAt:c.dueAt,acknowledged,total,pending:Math.max(0,total-acknowledged),completionPercent:total?Math.round(acknowledged/total*100):100};
 }));
 const policyIds=[...new Set(reviews.map(r=>String(r.policyId)))];
 const policies=await Policy.find({organizationId,_id:{$in:policyIds}}).select("title slug").lean();
 const titles=new Map(policies.map(p=>[String(p._id),p.title]));
 const reviewForecast=reviews.map(r=>({id:String(r._id),policyId:String(r.policyId),policyTitle:titles.get(String(r.policyId))||"Policy",dueAt:r.dueAt,notes:r.notes}));
 const [totalPolicies,publishedPolicies,overdueReviews,openApprovals]=await Promise.all([
  Policy.countDocuments({organizationId}),
  Policy.countDocuments({organizationId,status:"published"}),
  Review.countDocuments({organizationId,status:"scheduled",dueAt:{$lt:now}}),
  Workflow.countDocuments({organizationId,status:"pending"})
 ]);
 return res.json({generatedAt:now,windowDays:30,summary:{totalPolicies,publishedPolicies,openApprovals,overdueReviews},statusBreakdown:statusBreakdown.map(x=>({status:x._id,count:x.count})),campaignProgress,reviewForecast});
});
router.get("/reports/policies.csv",permit("owner","admin","policy_owner","viewer"),async(req:AuthRequest,res)=>{
 const organizationId=req.principal!.organizationId,items=await Policy.find({organizationId}).sort({updatedAt:-1}).limit(5000).lean();
 const cell=(value:unknown)=>{const raw=value==null?"":value instanceof Date?value.toISOString():String(value);return '"'+raw.replace(/"/g,'""')+'"';};
 const rows=[["Title","Slug","Category","Owner team","Status","Effective at","Next review at","Updated at"],...items.map(p=>[p.title,p.slug,p.category,p.ownerTeam,p.status,p.effectiveAt,p.nextReviewAt,p.updatedAt])];
 res.setHeader("Content-Type","text/csv; charset=utf-8");
 res.setHeader("Content-Disposition",'attachment; filename="policyflow-policy-register.csv"');
 return res.send("\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n"));
});


router.get("/audit.csv",permit("owner","admin"),async(req:AuthRequest,res)=>{
 const filter:Record<string,unknown>={organizationId:req.principal!.organizationId};
 if(typeof req.query.action==="string"&&req.query.action.length<=100)filter.action=req.query.action;
 if(typeof req.query.entityType==="string"&&req.query.entityType.length<=100)filter.entityType=req.query.entityType;
 const from=typeof req.query.from==="string"?new Date(req.query.from):null,to=typeof req.query.to==="string"?new Date(req.query.to):null;
 if((from&&!Number.isNaN(from.getTime()))||(to&&!Number.isNaN(to.getTime())))filter.createdAt={...(from&&!Number.isNaN(from.getTime())?{$gte:from}:{}),...(to&&!Number.isNaN(to.getTime())?{$lte:to}:{})};
 const items=await Audit.find(filter).sort({createdAt:-1}).limit(5000).lean();
 const cell=(value:unknown)=>'"'+String(value??"").replace(/"/g,'""')+'"';
 const rows=[["Timestamp","Actor ID","Action","Entity type","Entity ID","Metadata"],...items.map(e=>[e.createdAt,e.actorId,e.action,e.entityType,e.entityId,JSON.stringify(e.metadata||{})])];
 res.setHeader("Content-Type","text/csv; charset=utf-8");
 res.setHeader("Content-Disposition",'attachment; filename="policyflow-audit-trail.csv"');
 return res.send("\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n"));
});

export const policyFlowRouter=router;
