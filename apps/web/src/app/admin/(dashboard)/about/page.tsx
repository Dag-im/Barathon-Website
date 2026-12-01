"use client";

import { BlocksEditor } from "@/components/admin/blocks-editor";
import { CoreValuesScreen, LeaderMessagesScreen, TimelineScreen } from "@/components/admin/about-admin";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * About page administration (defect N12). The page blocks are edited in the block editor; the CEO message, timeline
 * entries, mission statements and values have their own screens because their content is not block data.
 */
export default function AboutAdminPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold leading-8">About page</h1>
        <p className="text-[13px] text-[#4B5563]">Edit the page layout, the CEO message, the history timeline, the mission and the values.</p>
      </div>
      <Tabs defaultValue="blocks" className="space-y-6">
        <TabsList className="!h-auto w-full flex-wrap justify-start gap-1 rounded-none border-b border-[#E5E7EB] bg-transparent p-0">
          <TabsTrigger value="blocks" className="min-h-11 flex-none rounded-none border-b-2 border-transparent px-3 data-[state=active]:border-[#2F447D] data-[state=active]:bg-transparent data-[state=active]:shadow-none">Page blocks</TabsTrigger>
          <TabsTrigger value="ceo" className="min-h-11 flex-none rounded-none border-b-2 border-transparent px-3 data-[state=active]:border-[#2F447D] data-[state=active]:bg-transparent data-[state=active]:shadow-none">CEO message</TabsTrigger>
          <TabsTrigger value="timeline" className="min-h-11 flex-none rounded-none border-b-2 border-transparent px-3 data-[state=active]:border-[#2F447D] data-[state=active]:bg-transparent data-[state=active]:shadow-none">Timeline</TabsTrigger>
          <TabsTrigger value="mission" className="min-h-11 flex-none rounded-none border-b-2 border-transparent px-3 data-[state=active]:border-[#2F447D] data-[state=active]:bg-transparent data-[state=active]:shadow-none">Mission</TabsTrigger>
          <TabsTrigger value="values" className="min-h-11 flex-none rounded-none border-b-2 border-transparent px-3 data-[state=active]:border-[#2F447D] data-[state=active]:bg-transparent data-[state=active]:shadow-none">Values</TabsTrigger>
        </TabsList>
        <TabsContent value="blocks"><BlocksEditor pageKey="about" title="Page blocks" titleAs="h2" /></TabsContent>
        <TabsContent value="ceo"><LeaderMessagesScreen /></TabsContent>
        <TabsContent value="timeline"><TimelineScreen /></TabsContent>
        <TabsContent value="mission"><CoreValuesScreen group="MISSION" /></TabsContent>
        <TabsContent value="values"><CoreValuesScreen group="VALUE" /></TabsContent>
      </Tabs>
    </div>
  );
}
