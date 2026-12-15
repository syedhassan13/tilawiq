import {expect,it} from "vitest";
import {assignWeekdays,routineFor} from "@/lib/engine/calendar";
import {logChanges} from "@/lib/sync";
import {routinesFor,START} from "./fixtures";
it("confirmed work weekdays replace university without affecting overrides",()=>{
 const [uni,job]=routinesFor("university","job");
 const rs=assignWeekdays([uni],[{...job,days:[1,2,3,4,5]}]);
 expect(routineFor(rs,START)?.id).toBe(job.id);
 expect(routineFor(rs,START,{[START]:uni.id})?.id).toBe(uni.id);
 expect(rs[1].days).toEqual([0,6]);
});
it("limits undo to known logs and never resends known entries",()=>{
 const log={id:"a",source:"app" as const,at:"",date:START,from:0,to:1};
 expect(logChanges(["a","b"],[log])).toEqual({additions:[],removals:["b"]});
 expect(logChanges([], [log]).additions).toEqual([log]);
});
