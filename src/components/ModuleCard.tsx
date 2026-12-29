import { Module } from '@/types/api';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, CheckCircle2, Circle, BookOpen } from 'lucide-react';
import { motion } from 'framer-motion';

interface ModuleCardProps {
  module: Module;
  status: 'not_started' | 'in_progress' | 'completed';
  openedResourcesCount?: number;
  isSelected?: boolean;
  onClick: () => void;
}

export const ModuleCard = ({
  module,
  status,
  openedResourcesCount = 0,
  isSelected = false,
  onClick,
}: ModuleCardProps) => {
  const moduleTitle = module.module_name || (module as any).title || `Module ${module.id}`;
  const estimatedTime = module.estimated_time || (module as any).estimated_duration || '';
  const totalResources = module.resources?.length || 0;
  const statusConfig = {
    not_started: { icon: Circle, color: 'text-muted-foreground', bg: 'bg-muted' },
    in_progress: { icon: Circle, color: 'text-accent', bg: 'bg-accent/10' },
    completed: { icon: CheckCircle2, color: 'text-success', bg: 'bg-success/10' },
  };

  const config = statusConfig[status];
  const StatusIcon = config.icon;

  return (
    <motion.div
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 400 }}
    >
      <Card 
        className={`p-4 cursor-pointer transition-all hover:shadow-lg border-2 ${
          isSelected
            ? 'border-primary ring-1 ring-primary/40 bg-primary/5'
            : status === 'completed'
            ? 'border-success/30'
            : 'border-transparent'
        }`}
        onClick={onClick}
      >
        <div className="flex items-start gap-3">
          <div className={`p-2 rounded-lg ${config.bg}`}>
            <StatusIcon className={`h-5 w-5 ${config.color}`} />
          </div>
          
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2 mb-1">
              <h3 className="font-semibold text-base line-clamp-2">
                {moduleTitle}
              </h3>
              {status !== 'not_started' && (
                <Badge
                  variant={status === 'completed' ? 'default' : 'outline'}
                  className={
                    status === 'completed'
                      ? 'bg-success/15 text-success border-success/30 hover:bg-success/20 shrink-0 text-[11px]'
                      : 'border-accent/40 text-accent shrink-0 text-[11px]'
                  }
                >
                  {status === 'completed' ? 'Completed' : 'In Progress'}
                </Badge>
              )}
            </div>

            <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
              {module.description}
            </p>

            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              {estimatedTime && (
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {estimatedTime}
                </div>
              )}

              <div>
                {module.skills_covered.length} skills
              </div>

              {totalResources > 0 && (
                <div className="flex items-center gap-1">
                  <BookOpen className="h-3 w-3" />
                  {openedResourcesCount}/{totalResources} resources
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1 mt-3">
              {module.skills_covered.slice(0, 3).map((skill, index) => (
                <Badge key={index} variant="secondary" className="text-xs">
                  {skill}
                </Badge>
              ))}
              {module.skills_covered.length > 3 && (
                <Badge variant="outline" className="text-xs">
                  +{module.skills_covered.length - 3}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </Card>
    </motion.div>
  );
};