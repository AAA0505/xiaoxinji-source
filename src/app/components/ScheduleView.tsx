import React, { useState, useRef, useEffect } from "react";
import { 
  X, 
  Plus, 
  Trash2, 
  Clock, 
  Calendar, 
  Wand2,
  Check,
  Edit2,
  Save
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "@/lib/utils";
import { Persona, ScheduleItem } from "./types";
import TextareaAutosize from 'react-textarea-autosize';

interface ScheduleViewProps {
  persona: Persona;
  schedule: ScheduleItem[];
  onUpdateSchedule: (newSchedule: ScheduleItem[]) => void;
  onClose: () => void;
  onGenerate: () => void;
  isGenerating: boolean;
  allowDynamicSchedule?: boolean;
  onToggleDynamicSchedule?: (enabled: boolean) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  persona,
  schedule,
  onUpdateSchedule,
  onClose,
  onGenerate,
  isGenerating,
  allowDynamicSchedule = false,
  onToggleDynamicSchedule
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{time: string, activity: string}>({ time: "", activity: "" });
  
  // Sort schedule by time
  const sortedSchedule = [...schedule].sort((a, b) => a.time.localeCompare(b.time));
  
  const handleEditClick = (item: ScheduleItem) => {
    setEditingId(item.id);
    setEditForm({ time: item.time, activity: item.activity });
  };

  const handleSaveEdit = () => {
    if (!editingId) return;
    const newSchedule = schedule.map(item => 
      item.id === editingId 
        ? { ...item, time: editForm.time, activity: editForm.activity }
        : item
    );
    onUpdateSchedule(newSchedule);
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    if (window.confirm("确定要删除这条日程吗？")) {
      onUpdateSchedule(schedule.filter(item => item.id !== id));
    }
  };

  const handleAdd = () => {
    const newId = Date.now().toString();
    // Find a gap or add to end
    const lastTime = sortedSchedule.length > 0 ? sortedSchedule[sortedSchedule.length - 1].time : "08:00";
    let [hours, mins] = lastTime.split(':').map(Number);
    hours += 1;
    if (hours > 23) hours = 0;
    const nextTime = `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
    
    const newItem: ScheduleItem = {
      id: newId,
      time: nextTime,
      activity: "新安排"
    };
    
    onUpdateSchedule([...schedule, newItem]);
    setEditingId(newId);
    setEditForm({ time: nextTime, activity: "新安排" });
  };

  const displayName = persona.remark || persona.name;
  const today = new Date();
  const dateStr = `${today.getMonth() + 1}月${today.getDate()}日`;

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-white w-full max-w-md h-[80vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white z-10">
            <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center">
                    <Calendar className="text-blue-500" size={20} />
                </div>
                <div>
                    <h2 className="font-bold text-gray-900">{displayName}的今日日程</h2>
                    <p className="text-xs text-gray-500">{dateStr} · {schedule.length} 个事项</p>
                </div>
            </div>
            
            <div className="flex items-center gap-2">
                 {onToggleDynamicSchedule && (
                     <div className="flex items-center gap-2 bg-gray-50 px-3 py-1.5 rounded-full border border-gray-100">
                         <span className="text-xs text-gray-500 font-medium">实时变动</span>
                         <button 
                             onClick={() => onToggleDynamicSchedule(!allowDynamicSchedule)}
                             className={cn(
                                 "w-8 h-4 rounded-full transition-colors relative",
                                 allowDynamicSchedule ? "bg-green-500" : "bg-gray-300"
                             )}
                         >
                             <div className={cn(
                                 "absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full shadow-sm transition-transform duration-200",
                                 allowDynamicSchedule ? "translate-x-4" : "translate-x-0"
                             )} />
                         </button>
                     </div>
                 )}
                 <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                     <X size={20} className="text-gray-500" />
                 </button>
            </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
            {schedule.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-400 space-y-4">
                    <Clock size={48} className="opacity-20" />
                    <p>暂无今日日程</p>
                    <button 
                        onClick={onGenerate}
                        disabled={isGenerating}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-full font-medium shadow-sm hover:bg-blue-600 transition-colors disabled:opacity-50"
                    >
                        <Wand2 size={16} />
                        {isGenerating ? "生成中..." : "一键生成日程"}
                    </button>
                </div>
            ) : (
                <div className="relative space-y-6">
                    {/* Timeline Line */}
                    <div className="absolute left-[27px] top-4 bottom-4 w-0.5 bg-gray-200"></div>

                    {sortedSchedule.map((item, index) => (
                        <div key={item.id} className="relative flex gap-4 group pl-12">
                            {/* Dot */}
                            <div className={cn(
                                "absolute left-[19px] top-3 w-4 h-4 rounded-full border-2 bg-white z-10 transition-colors",
                                item.isCompleted ? "border-green-500 bg-green-50" : "border-blue-500 bg-blue-50"
                            )}></div>

                            <div className="flex-1">
                                {editingId === item.id ? (
                                    <div className="bg-white p-3 rounded-xl shadow-lg border border-blue-200 space-y-3 animate-in fade-in zoom-in-95 duration-200">
                                        <div className="flex items-center gap-2">
                                            <Clock size={16} className="text-blue-500" />
                                            <input 
                                                type="time" 
                                                value={editForm.time}
                                                onChange={(e) => setEditForm({...editForm, time: e.target.value})}
                                                className="bg-gray-50 border border-gray-200 rounded px-2 py-1 text-sm focus:outline-none focus:border-blue-500"
                                            />
                                        </div>
                                        <TextareaAutosize
                                            value={editForm.activity}
                                            onChange={(e) => setEditForm({...editForm, activity: e.target.value})}
                                            className="w-full resize-none bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm focus:outline-none focus:border-blue-500"
                                            minRows={2}
                                            placeholder="做什么呢..."
                                        />
                                        <div className="flex justify-end gap-2">
                                            <button 
                                                onClick={() => handleDelete(item.id)}
                                                className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                            <button 
                                                onClick={() => setEditingId(null)}
                                                className="px-3 py-1.5 text-gray-500 hover:bg-gray-100 rounded-lg text-sm"
                                            >
                                                取消
                                            </button>
                                            <button 
                                                onClick={handleSaveEdit}
                                                className="px-3 py-1.5 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600 shadow-sm flex items-center gap-1"
                                            >
                                                <Save size={14} />
                                                保存
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div 
                                        onClick={() => handleEditClick(item)}
                                        className="bg-white p-3 rounded-xl border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-200 transition-all cursor-pointer group"
                                    >
                                        <div className="flex justify-between items-start mb-1">
                                            <span className="text-xs font-bold text-blue-500 bg-blue-50 px-2 py-0.5 rounded-full">
                                                {item.time}
                                            </span>
                                            <Edit2 size={12} className="text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </div>
                                        <p className="text-gray-700 text-sm leading-relaxed whitespace-pre-wrap">{item.activity}</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-white border-t border-gray-100 flex gap-3">
             <button 
                onClick={onGenerate}
                disabled={isGenerating}
                className="flex-1 py-3 bg-blue-50 text-blue-600 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-100 transition-colors disabled:opacity-50"
             >
                <Wand2 size={18} />
                {isGenerating ? "规划中..." : `${displayName}自己规划`}
             </button>
             <button 
                onClick={handleAdd}
                className="flex-1 py-3 bg-black text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity shadow-lg"
             >
                <Plus size={18} />
                添加事项
             </button>
        </div>
      </motion.div>
    </div>
  );
};
