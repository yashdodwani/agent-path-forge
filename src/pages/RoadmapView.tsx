import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LayoutGrid, Box, MessageSquare, RefreshCw, Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { ThreeDGraph } from '@/components/ThreeDGraph';
import { GraphErrorBoundary } from '@/components/GraphErrorBoundary';
import { ModuleCard } from '@/components/ModuleCard';
import { ModuleDetailPanel } from '@/components/ModuleDetailPanel';
import { ChatPanel } from '@/components/ChatPanel';
import { ProgressBar } from '@/components/ProgressBar';
import { conversationApi } from '@/api/client';
import { toast } from 'sonner';

const RoadmapView = () => {
  const navigate = useNavigate();
  const {
    modules,
    moduleProgress,
    clickedResources,
    selectedModuleId,
    setSelectedModuleId,
    viewMode,
    setViewMode,
    conversationId,
    setConversationId,
    setModules,
    setMessages,
    syncProgressFromServer,
  } = useAppStore();

  const [isRegenerating, setIsRegenerating] = useState(false);
  const [showChat, setShowChat] = useState(false);

  // Sync persisted progress and clicked resource links from backend on session load
  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    conversationApi
      .getProgress(conversationId)
      .then((res) => {
        if (!cancelled) {
          syncProgressFromServer(res.module_progress, res.clicked_resources);
        }
      })
      .catch((err) => {
        console.warn('Could not sync session progress:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [conversationId, syncProgressFromServer]);

  const selectedModule = modules.find((m) => m.id === selectedModuleId) || null;
  const completedCount = Object.values(moduleProgress).filter((s) => s === 'completed').length;

  const handleModuleClick = (moduleId: number) => {
    setSelectedModuleId(moduleId);
  };

  const handleRegenerate = async () => {
    if (!conversationId) {
      toast.error('No active conversation');
      return;
    }

    setIsRegenerating(true);
    try {
      const roadmap = await conversationApi.regenerateRoadmap(conversationId);

      const newModules = Array.isArray(roadmap)
        ? roadmap
        : Array.isArray((roadmap as any).modules)
        ? (roadmap as any).modules
        : Array.isArray((roadmap as any).roadmap)
        ? (roadmap as any).roadmap
        : null;

      if (!newModules) {
        console.warn('regenerateRoadmap returned unexpected shape:', roadmap);
        toast.error('Received unexpected response from backend');
        setIsRegenerating(false);
        return;
      }

      setModules(newModules);
      if ((roadmap as any)?.roadmap_id) {
        setConversationId((roadmap as any).roadmap_id);
        setMessages([]);
      }
      toast.success('Roadmap regenerated successfully!');
    } catch (error) {
      toast.error('Failed to regenerate roadmap');
    } finally {
      setIsRegenerating(false);
    }
  };

  if (modules.length === 0) {
    navigate('/roadmaps/new');
    return null;
  }

  // Responsive 12-column workspace grid so the module detail sidebar docks
  // alongside the roadmap and chatbot instead of covering/hiding the chat UI.
  const hasDetail = Boolean(selectedModule);

  const roadmapColClass =
    hasDetail && showChat
      ? 'lg:col-span-7 xl:col-span-4'
      : hasDetail
      ? 'lg:col-span-7'
      : showChat
      ? 'lg:col-span-8'
      : 'lg:col-span-12';

  const detailColClass =
    hasDetail && showChat ? 'lg:col-span-5 xl:col-span-4' : 'lg:col-span-5';

  const chatColClass =
    hasDetail && showChat ? 'lg:col-span-12 xl:col-span-4' : 'lg:col-span-4';

  return (
    <div className="max-w-[1600px] mx-auto px-4 lg:px-6 py-8 space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
      >
        <div>
          <h1 className="text-3xl font-bold mb-2">Your Learning Roadmap</h1>
          <p className="text-muted-foreground">
            Interactive 3D visualization of your personalized learning path
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant={showChat ? 'default' : 'outline'}
            onClick={() => setShowChat(!showChat)}
            className="gap-2"
          >
            <MessageSquare className="h-4 w-4" />
            {showChat ? 'Hide' : 'Show'} Assistant
          </Button>
          <Button
            variant="outline"
            onClick={handleRegenerate}
            disabled={isRegenerating}
            className="gap-2"
          >
            {isRegenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Regenerate
          </Button>
        </div>
      </motion.div>

      {/* Progress Bar */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card className="p-6 glass">
          <ProgressBar completed={completedCount} total={modules.length} />
        </Card>
      </motion.div>

      {/* Main Responsive Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Graph / List View */}
        <motion.div
          layout
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25 }}
          className={roadmapColClass}
        >
          <Card className="p-6 glass h-[680px] flex flex-col overflow-hidden">
            <Tabs
              value={viewMode}
              onValueChange={(v) => setViewMode(v as '3d' | '2d')}
              className="flex flex-col flex-1 min-h-0"
            >
              <TabsList className="mb-4 w-fit shrink-0">
                <TabsTrigger value="3d" className="gap-2">
                  <Box className="h-4 w-4" />
                  3D View
                </TabsTrigger>
                <TabsTrigger value="2d" className="gap-2">
                  <LayoutGrid className="h-4 w-4" />
                  List View
                </TabsTrigger>
              </TabsList>

              <TabsContent value="3d" className="flex-1 min-h-0 mt-0">
                {viewMode === '3d' && (
                  <GraphErrorBoundary fallbackAction={() => setViewMode('2d')}>
                    <ThreeDGraph modules={modules} onModuleClick={handleModuleClick} />
                  </GraphErrorBoundary>
                )}
              </TabsContent>

              <TabsContent
                value="2d"
                className="flex-1 min-h-0 mt-0 space-y-4 overflow-y-auto pr-1"
              >
                {modules.map((module) => {
                  const visited = clickedResources?.[module.id] || [];
                  const openedCount = (module.resources || []).filter((r) =>
                    visited.includes(r.url)
                  ).length;
                  return (
                    <ModuleCard
                      key={module.id}
                      module={module}
                      status={moduleProgress[module.id] || 'not_started'}
                      openedResourcesCount={openedCount}
                      isSelected={selectedModuleId === module.id}
                      onClick={() => handleModuleClick(module.id)}
                    />
                  );
                })}
              </TabsContent>
            </Tabs>
          </Card>
        </motion.div>

        {/* Docked Module Detail Panel (Desktop lg+: inline column, never covers chat) */}
        {selectedModule && (
          <motion.div
            key={selectedModule.id}
            layout
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
            className={`hidden lg:block ${detailColClass}`}
          >
            <ModuleDetailPanel
              module={selectedModule}
              variant="docked"
              onClose={() => setSelectedModuleId(null)}
            />
          </motion.div>
        )}

        {/* Chat Panel (Always visible alongside roadmap and module details) */}
        {showChat && (
          <motion.div
            layout
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
            className={chatColClass}
          >
            <ChatPanel
              className="h-[680px]"
              onClose={() => setShowChat(false)}
            />
          </motion.div>
        )}
      </div>

      {/* Mobile Module Detail Drawer (< lg screens only) */}
      <div className="lg:hidden">
        <ModuleDetailPanel
          module={selectedModule}
          variant="drawer"
          onClose={() => setSelectedModuleId(null)}
        />
      </div>
    </div>
  );
};

export default RoadmapView;
