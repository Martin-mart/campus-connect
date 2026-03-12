import { format } from 'date-fns';
import { Calendar, Clock, MapPin, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface Session {
  id: string;
  title: string;
  courseName: string;
  courseCode: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  location: string;
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  attendanceCount?: number;
  totalStudents?: number;
}

interface RecentSessionsProps {
  sessions: Session[];
  onSessionClick?: (session: Session) => void;
}

const statusConfig = {
  scheduled: { label: 'Scheduled', className: 'bg-info/15 text-info border-info/30' },
  active: { label: 'In Progress', className: 'bg-success/15 text-success border-success/30' },
  completed: { label: 'Completed', className: 'bg-muted text-muted-foreground border-muted' },
  cancelled: { label: 'Cancelled', className: 'bg-destructive/15 text-destructive border-destructive/30' },
};

export function RecentSessions({ sessions, onSessionClick }: RecentSessionsProps) {
  if (sessions.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-display">Recent Sessions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Calendar className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-muted-foreground">No sessions scheduled</p>
            <p className="text-sm text-muted-foreground/70">
              Sessions will appear here once created
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-display">Recent Sessions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {sessions.map((session) => (
          <div
            key={session.id}
            onClick={() => onSessionClick?.(session)}
            className={cn(
              'p-4 rounded-lg border bg-card transition-all duration-200 cursor-pointer',
              'hover:shadow-md hover:border-accent/30',
              session.status === 'active' && 'border-l-4 border-l-success'
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-foreground">
                    {session.title || session.courseName}
                  </span>
                  <Badge
                    variant="outline"
                    className={cn('text-xs', statusConfig[session.status].className)}
                  >
                    {statusConfig[session.status].label}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  {session.courseCode} - {session.courseName}
                </p>
                <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4" />
                    <span>{format(session.scheduledStart, 'MMM d, yyyy')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4" />
                    <span>
                      {format(session.scheduledStart, 'h:mm a')} -{' '}
                      {format(session.scheduledEnd, 'h:mm a')}
                    </span>
                  </div>
                  {session.location && (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-4 w-4" />
                      <span>{session.location}</span>
                    </div>
                  )}
                </div>
              </div>
              {session.attendanceCount !== undefined && session.totalStudents !== undefined && (
                <div className="flex items-center gap-2 text-sm">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium">
                    {session.attendanceCount}/{session.totalStudents}
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
