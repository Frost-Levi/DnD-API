import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SessionPlannerService } from '../../services/session-planner.service';

@Component({
  selector: 'app-session-planner',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './session-planner.html',
  styleUrl: './session-planner.scss'
})
export class SessionPlannerComponent implements OnInit {
  sessions: any[] = [];
  currentSession: any = null;

  constructor(private sessionPlannerService: SessionPlannerService) {}

  ngOnInit() {
    // TODO: Load sessions from service
    this.sessions = this.sessionPlannerService.getSessions();
    console.log('Session Planner page loaded');
  }

  onCreateNewSession() {
    // TODO: Open modal to create new session
    console.log('Create new session clicked');
  }

  onSelectSession(sessionId: string) {
    // TODO: Load selected session
    console.log('Session selected:', sessionId);
  }

  onSaveLink(sessionId: string) {
    // TODO: Add link to current session
    this.sessionPlannerService.saveLink(sessionId, {});
  }

  onAddNote(itemId: string) {
    // TODO: Add note to item
    this.sessionPlannerService.addNote(itemId, '');
  }

  onAddEncounter(sessionId: string) {
    // TODO: Add new encounter to session
    this.sessionPlannerService.addEncounter(sessionId, {});
  }

  onInitiativeTracker(sessionId: string) {
    // TODO: Open initiative tracker
    console.log('Initiative tracker clicked for session:', sessionId);
  }

  onAddNPC(sessionId: string) {
    // TODO: Add NPC to session
    this.sessionPlannerService.addNPC(sessionId, {});
  }

  onAddQuest(sessionId: string) {
    // TODO: Add quest to session
    this.sessionPlannerService.addQuest(sessionId, {});
  }

  onSessionChecklist(sessionId: string) {
    // TODO: Open session checklist
    this.sessionPlannerService.getSessionChecklist(sessionId);
  }
}
