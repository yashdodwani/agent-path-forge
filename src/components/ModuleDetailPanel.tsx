import { Module, Resource } from '@/types/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  X,
  Clock,
  BookOpen,
  ExternalLink,
  CheckCircle,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { conversationApi } from '@/api/client';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface ModuleDetailPanelProps {
  module: Module | null;
  onClose: () => void;
  variant?: 'docked' | 'drawer';
  className?: string;
}

export const ModuleDetailPanel = ({
  module,
  onClose,
  variant = 'docked',
  className,
}: ModuleDetailPanelProps) => {
  const {
    moduleProgress,
    clickedResources,
    setModuleProgress,
    recordResourceClick,
    conversationId,
  } = useAppStore();

  if (!module) return null;

  const status = moduleProgress[module.id] || 'not_started';
  const visitedUrls = clickedResources?.[module.id] || [];
  const totalResources = module.resources.length;
  const openedCount = module.resources.filter((r) =>
    visitedUrls.includes(r.url)
  ).length;

  const moduleTitle =
    module.module_name || (module as any).title || `Module ${module.id}`;
  const estimatedTime =
    module.estimated_time || (module as any).estimated_duration || '';

  const handleStatusChange = async (
    newStatus: 'not_started' | 'in_progress' | 'completed'
  ) => {
    if (!conversationId) {
      toast.error('No active conversation');
      return;
    }

    try {
      await conversationApi.updateProgress(conversationId, {
        module_id: module.id,
        status: newStatus,
      });

      setModuleProgress(module.id, newStatus);
      toast.success(`Module marked as ${newStatus.replace('_', ' ')}`);
    } catch (error) {
      toast.error('Failed to update progress');
    }
  };

  const handleResourceClick = (resource: Resource) => {
    const result = recordResourceClick(
      module.id,
      resource.url,
      module.resources.length
    );

    if (result.statusChanged) {
      if (result.status === 'completed') {
        toast.success(
          `All ${result.totalResources} resources opened — module marked Completed!`
        );
      } else if (result.status === 'in_progress') {
        toast.info(
          `Module moved to In Progress (${result.clickedCount}/${result.totalResources} resources opened)`
        );
      }
    }

    if (conversationId) {
      conversationApi
        .recordResourceClick(conversationId, {
          module_id: module.id,
          resource_url: resource.url,
          resource_title: resource.title,
          total_resources: module.resources.length,
        })
        .then((serverRes) => {
          if (serverRes.status && serverRes.status !== result.status) {
            setModuleProgress(module.id, serverRes.status);
          }
        })
        .catch((err) => {
          console.error('Failed to sync resource click to backend:', err);
        });
    }
  };

  const panelContent = (
    <div className="flex flex-col h-full min-h-0">
      {/* Sticky Header */}
      <div className="p-5 border-b flex items-start justify-between gap-3 shrink-0">
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-bold leading-snug mb-1.5 break-words">
            {moduleTitle}
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {estimatedTime && (
              <div className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                <span>{estimatedTime}</span>
              </div>
            )}
            <div className="flex items-center gap-1">
              <BookOpen className="h-3.5 w-3.5" />
              <span>
                {openedCount}/{totalResources} resources opened
              </span>
            </div>
          </div>
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="h-8 w-8 shrink-0"
          aria-label="Close module details"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-0">
        {/* Status Controls */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold">Status</h3>
            <span className="text-[11px] text-muted-foreground">
              Auto-tracked via links
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={status === 'not_started' ? 'default' : 'outline'}
              size="sm"
              onClick={() => handleStatusChange('not_started')}
              className="flex items-center gap-1.5"
            >
              <Circle className="h-3.5 w-3.5" />
              Not Started
            </Button>
            <Button
              variant={status === 'in_progress' ? 'default' : 'outline'}
              size="sm"
              onClick={() => handleStatusChange('in_progress')}
              className="flex items-center gap-1.5"
            >
              <Circle className="h-3.5 w-3.5 text-accent" />
              In Progress
            </Button>
            <Button
              variant={status === 'completed' ? 'default' : 'outline'}
              size="sm"
              onClick={() => handleStatusChange('completed')}
              className="flex items-center gap-1.5"
            >
              <CheckCircle className="h-3.5 w-3.5 text-success" />
              Completed
            </Button>
          </div>
        </Card>

        {/* Description */}
        {module.description && (
          <div>
            <h3 className="text-sm font-semibold mb-1.5">Description</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {module.description}
            </p>
          </div>
        )}

        {/* Why this module is needed */}
        {module.why_needed && (
          <div>
            <h3 className="text-sm font-semibold mb-1.5">Why This Module</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {module.why_needed}
            </p>
          </div>
        )}

        {/* Skills Covered */}
        {module.skills_covered.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold mb-2.5">Skills Covered</h3>
            <div className="flex flex-wrap gap-1.5">
              {module.skills_covered.map((skill, index) => (
                <Badge key={index} variant="secondary" className="text-xs">
                  {skill}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Resources */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-sm font-semibold">Learning Resources</h3>
            {totalResources > 0 && (
              <Badge
                variant={openedCount >= totalResources ? 'default' : 'outline'}
                className="text-[11px]"
              >
                {openedCount}/{totalResources} opened
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mb-2.5">
            Opening a resource starts this module; opening all resources marks it completed.
          </p>

          {module.resources.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No resources attached to this module yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {module.resources.map((resource, index) => {
                const isVisited = visitedUrls.includes(resource.url);
                return (
                  <Card
                    key={index}
                    className={cn(
                      'p-3.5 hover:shadow-md transition-all',
                      isVisited && 'border-success/40 bg-success/5'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <a
                          href={resource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleResourceClick(resource)}
                          className="font-medium text-sm mb-1 break-words hover:text-primary hover:underline flex items-start gap-1.5"
                        >
                          {isVisited && (
                            <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                          )}
                          <span>{resource.title}</span>
                        </a>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="outline" className="text-[11px]">
                            {resource.type}
                          </Badge>
                          {resource.duration && <span>{resource.duration}</span>}
                          {isVisited && (
                            <span className="text-success font-medium">Opened</span>
                          )}
                        </div>
                        {resource.reason && (
                          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                            {resource.reason}
                          </p>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        asChild
                      >
                        <a
                          href={resource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleResourceClick(resource)}
                          aria-label={`Open ${resource.title}`}
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (variant === 'docked') {
    return (
      <Card className={cn('glass h-[680px] overflow-hidden', className)}>
        {panelContent}
      </Card>
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        key="backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 top-16 bg-background/60 backdrop-blur-sm z-40"
      />
      <motion.div
        key="drawer"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 220 }}
        className={cn(
          'fixed right-0 top-16 bottom-0 w-full sm:w-[440px] bg-background border-l shadow-2xl z-50 overflow-hidden',
          className
        )}
      >
        {panelContent}
      </motion.div>
    </AnimatePresence>
  );
};
