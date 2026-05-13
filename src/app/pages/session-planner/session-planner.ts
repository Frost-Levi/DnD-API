import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SessionPlannerService, SessionItem, InitiativeCombatant, NPC, Quest, ChecklistItem } from '../../services/session-planner.service';

@Component({
  selector: 'app-session-planner',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './session-planner.html',
  styleUrl: './session-planner.scss'
})
export class SessionPlannerComponent {
  constructor(readonly sessionPlannerService: SessionPlannerService) {}

  get sessions() {
    return this.sessionPlannerService.sessions;
  }

  readonly currentSession = signal<SessionItem | null>(null);
  
  // Create session modal
  readonly showCreateModal = signal(false);
  readonly newSessionName = signal('');
  readonly creatingSession = signal(false);

  // Link modal state
  readonly showLinkModal = signal(false);
  readonly linkTitle = signal('');
  readonly linkPath = signal('');
  readonly linkNotes = signal('');
  readonly addingLink = signal(false);

  // Encounter modal state
  readonly showEncounterModal = signal(false);
  readonly encounterName = signal('');
  readonly encounterNotes = signal('');
  readonly addingEncounter = signal(false);

  // Initiative modal state
  readonly showInitiativeModal = signal(false);
  readonly combatantName = signal('');
  readonly combatantInitiative = signal('');
  readonly combatantAC = signal('');
  readonly combatantHP = signal('');
  readonly combatantNotes = signal('');
  readonly combatantIsPlayer = signal(false);
  readonly addingCombatant = signal(false);

  // NPC modal state
  readonly showNPCModal = signal(false);
  readonly npcName = signal('');
  readonly npcDescription = signal('');
  readonly npcNotes = signal('');
  readonly addingNPC = signal(false);

  // Quest modal state
  readonly showQuestModal = signal(false);
  readonly questTitle = signal('');
  readonly questDescription = signal('');
  readonly addingQuest = signal(false);

  // Checklist modal state
  readonly showChecklistModal = signal(false);
  readonly checklistText = signal('');
  readonly addingChecklistItem = signal(false);

  async onCreateNewSession() {
    this.showCreateModal.set(true);
    this.newSessionName.set('');
  }

  async submitCreateSession() {
    const name = this.newSessionName().trim();
    console.log('[SessionPlannerComponent] submitCreateSession start, name=', name);
    if (!name) {
      console.log('[SessionPlannerComponent] submitCreateSession aborted: empty name');
      return;
    }
    
    this.creatingSession.set(true);
    try {
      const newSession = await this.sessionPlannerService.createSession(name);
      console.log('[SessionPlannerComponent] createSession returned', newSession?.id);
      // Close modal and reset input
      this.showCreateModal.set(false);
      this.newSessionName.set('');
      
      // Auto-select newly created session
      this.currentSession.set(newSession);
      console.log('[SessionPlannerComponent] New session selected', newSession?.id);
    } catch (err) {
      console.error('Failed to create session', err);
      alert('Failed to create session. Please check the console for details.');
    } finally {
      this.creatingSession.set(false);
      console.log('[SessionPlannerComponent] submitCreateSession finished');
    }
  }

  cancelCreateSession() {
    this.showCreateModal.set(false);
    this.newSessionName.set('');
  }

  onSelectSession(session: SessionItem) {
    this.currentSession.set(session);
  }

  async onDeleteSession(sessionId: string) {
    if (!confirm('Are you sure you want to delete this session?')) return;
    
    try {
      await this.sessionPlannerService.deleteSession(sessionId);
      if (this.currentSession()?.id === sessionId) {
        this.currentSession.set(null);
      }
    } catch (err) {
      console.error('Failed to delete session', err);
    }
  }

  // Link modal methods
  async onSaveLink(sessionId: string) {
    this.showLinkModal.set(true);
    this.linkTitle.set('');
    this.linkPath.set('');
    this.linkNotes.set('');
  }

  async submitAddLink() {
    const title = this.linkTitle().trim();
    const path = this.linkPath().trim();
    const notes = this.linkNotes().trim();
    
    if (!title || !path) return;
    
    this.addingLink.set(true);
    try {
      const session = this.currentSession();
      if (!session) throw new Error('No session selected');
      
      await this.sessionPlannerService.addLink(session.id, title, path, notes);
      
      // Update current session with new link
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) {
        this.currentSession.set(updated);
      }
      
      this.showLinkModal.set(false);
      this.linkTitle.set('');
      this.linkPath.set('');
      this.linkNotes.set('');
    } catch (err) {
      console.error('Failed to add link', err);
    } finally {
      this.addingLink.set(false);
    }
  }

  cancelAddLink() {
    this.showLinkModal.set(false);
    this.linkTitle.set('');
    this.linkPath.set('');
    this.linkNotes.set('');
  }

  // Encounter modal methods
  async onAddEncounter(sessionId: string) {
    this.showEncounterModal.set(true);
    this.encounterName.set('');
    this.encounterNotes.set('');
  }

  async submitAddEncounter() {
    const name = this.encounterName().trim();
    const notes = this.encounterNotes().trim();
    
    if (!name) return;
    
    this.addingEncounter.set(true);
    try {
      const session = this.currentSession();
      if (!session) throw new Error('No session selected');
      
      await this.sessionPlannerService.addEncounter(session.id, name, notes);
      
      // Update current session with new encounter
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) {
        this.currentSession.set(updated);
      }
      
      this.showEncounterModal.set(false);
      this.encounterName.set('');
      this.encounterNotes.set('');
    } catch (err) {
      console.error('Failed to add encounter', err);
    } finally {
      this.addingEncounter.set(false);
    }
  }

  cancelAddEncounter() {
    this.showEncounterModal.set(false);
    this.encounterName.set('');
    this.encounterNotes.set('');
  }

  async onAddNote(itemId: string) {
    // TODO: Add note to item
    console.log('Add note:', itemId);
  }

  // Initiative Tracker methods
  async onInitiativeTracker(sessionId: string) {
    this.showInitiativeModal.set(true);
    this.resetInitiativeForm();
  }

  resetInitiativeForm() {
    this.combatantName.set('');
    this.combatantInitiative.set('');
    this.combatantAC.set('');
    this.combatantHP.set('');
    this.combatantNotes.set('');
    this.combatantIsPlayer.set(false);
  }

  async submitAddCombatant() {
    const name = this.combatantName().trim();
    const initiative = parseInt(this.combatantInitiative());
    
    if (!name || isNaN(initiative)) return;
    
    this.addingCombatant.set(true);
    try {
      const session = this.currentSession();
      if (!session) throw new Error('No session selected');
      
      const combatant: InitiativeCombatant = {
        id: 'combatant-' + Date.now(),
        name,
        initiativeRoll: initiative,
        armorClass: this.combatantAC() ? parseInt(this.combatantAC()) : undefined,
        hitPoints: this.combatantHP() ? parseInt(this.combatantHP()) : undefined,
        notes: this.combatantNotes() || undefined,
        isPlayer: this.combatantIsPlayer()
      };
      
      await this.sessionPlannerService.addInitiativeCombatant(session.id, combatant);
      
      // Reload session
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) this.currentSession.set(updated);
      
      this.resetInitiativeForm();
      this.showInitiativeModal.set(false);
    } catch (err) {
      console.error('Failed to add combatant', err);
    } finally {
      this.addingCombatant.set(false);
    }
  }

  cancelAddCombatant() {
    this.showInitiativeModal.set(false);
    this.resetInitiativeForm();
  }

  getInitiativeOrder(): InitiativeCombatant[] {
    const session = this.currentSession();
    if (!session) return [];
    return this.sessionPlannerService.getInitiativeCombatants(session.id);
  }

  async removeFromInitiative(combatantId: string) {
    const session = this.currentSession();
    if (!session) return;
    
    try {
      await this.sessionPlannerService.removeInitiativeCombatant(session.id, combatantId);
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) this.currentSession.set(updated);
    } catch (err) {
      console.error('Failed to remove combatant', err);
    }
  }

  // NPC List methods
  async onAddNPC(sessionId: string) {
    this.showNPCModal.set(true);
    this.npcName.set('');
    this.npcDescription.set('');
    this.npcNotes.set('');
  }

  async submitAddNPC() {
    const name = this.npcName().trim();
    if (!name) return;
    
    this.addingNPC.set(true);
    try {
      const session = this.currentSession();
      if (!session) throw new Error('No session selected');
      
      await this.sessionPlannerService.addNPC(session.id, name, this.npcDescription(), this.npcNotes());
      
      // Reload session
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) this.currentSession.set(updated);
      
      this.showNPCModal.set(false);
      this.npcName.set('');
      this.npcDescription.set('');
      this.npcNotes.set('');
    } catch (err) {
      console.error('Failed to add NPC', err);
    } finally {
      this.addingNPC.set(false);
    }
  }

  cancelAddNPC() {
    this.showNPCModal.set(false);
    this.npcName.set('');
    this.npcDescription.set('');
    this.npcNotes.set('');
  }

  // Quest List methods
  async onAddQuest(sessionId: string) {
    this.showQuestModal.set(true);
    this.questTitle.set('');
    this.questDescription.set('');
  }

  async submitAddQuest() {
    const title = this.questTitle().trim();
    if (!title) return;
    
    this.addingQuest.set(true);
    try {
      const session = this.currentSession();
      if (!session) throw new Error('No session selected');
      
      await this.sessionPlannerService.addQuest(session.id, title, this.questDescription());
      
      // Reload session
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) this.currentSession.set(updated);
      
      this.showQuestModal.set(false);
      this.questTitle.set('');
      this.questDescription.set('');
    } catch (err) {
      console.error('Failed to add quest', err);
    } finally {
      this.addingQuest.set(false);
    }
  }

  cancelAddQuest() {
    this.showQuestModal.set(false);
    this.questTitle.set('');
    this.questDescription.set('');
  }

  async updateQuestStatus(questId: string, status: 'active' | 'completed' | 'abandoned') {
    const session = this.currentSession();
    if (!session) return;
    
    try {
      await this.sessionPlannerService.updateQuestStatus(session.id, questId, status);
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) this.currentSession.set(updated);
    } catch (err) {
      console.error('Failed to update quest status', err);
    }
  }

  // Checklist methods
  async onSessionChecklist(sessionId: string) {
    this.showChecklistModal.set(true);
    this.checklistText.set('');
  }

  async submitAddChecklistItem() {
    const text = this.checklistText().trim();
    if (!text) return;
    
    this.addingChecklistItem.set(true);
    try {
      const session = this.currentSession();
      if (!session) throw new Error('No session selected');
      
      await this.sessionPlannerService.addChecklistItem(session.id, text);
      
      // Reload session
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) this.currentSession.set(updated);
      
      this.checklistText.set('');
    } catch (err) {
      console.error('Failed to add checklist item', err);
    } finally {
      this.addingChecklistItem.set(false);
    }
  }

  cancelAddChecklistItem() {
    this.showChecklistModal.set(false);
    this.checklistText.set('');
  }

  async toggleChecklistItem(itemId: string) {
    const session = this.currentSession();
    if (!session) return;
    
    try {
      await this.sessionPlannerService.toggleChecklistItem(session.id, itemId);
      const updated = this.sessions().find(s => s.id === session.id);
      if (updated) this.currentSession.set(updated);
    } catch (err) {
      console.error('Failed to toggle checklist item', err);
    }
  }
}
