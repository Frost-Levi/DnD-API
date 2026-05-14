import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SessionPlannerService, SessionItem, InitiativeCombatant, NPC, Quest, ChecklistItem } from '../../services/session-planner.service';
import { CollectionService } from '../../services/collection.service';

@Component({
  selector: 'app-session-planner',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './session-planner.html',
  styleUrl: './session-planner.scss'
})
export class SessionPlannerComponent {
  constructor(
    readonly sessionPlannerService: SessionPlannerService,
    readonly collectionService: CollectionService,
    private router: Router
  ) {}

  get sessions() {
    return this.sessionPlannerService.sessions;
  }

  get savedCollectionItems() {
    return this.collectionService.collectionItems;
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
  readonly selectedCollectionItemId = signal('');
  readonly addingLink = signal(false);
  readonly showEditLinkModal = signal(false);
  readonly editingLinkId = signal('');

  // Encounter modal state
  readonly showEncounterModal = signal(false);
  readonly encounterName = signal('');
  readonly encounterNotes = signal('');
  readonly addingEncounter = signal(false);
  readonly editingEncounterId = signal('');

  // Initiative modal state
  readonly showInitiativeModal = signal(false);
  readonly combatantName = signal('');
  readonly combatantInitiative = signal('');
  readonly combatantAC = signal('');
  readonly combatantHP = signal('');
  readonly combatantNotes = signal('');
  readonly combatantIsPlayer = signal(false);
  readonly addingCombatant = signal(false);
  readonly editingCombatantId = signal('');

  // NPC modal state
  readonly showNPCModal = signal(false);
  readonly npcName = signal('');
  readonly npcDescription = signal('');
  readonly npcNotes = signal('');
  readonly addingNPC = signal(false);
  readonly editingNPCId = signal('');

  // Quest modal state
  readonly showQuestModal = signal(false);
  readonly questTitle = signal('');
  readonly questDescription = signal('');
  readonly addingQuest = signal(false);
  readonly editingQuestId = signal('');

  // Checklist modal state
  readonly showChecklistModal = signal(false);
  readonly checklistText = signal('');
  readonly addingChecklistItem = signal(false);
  readonly editingChecklistItemId = signal('');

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

  private refreshCurrentSession(sessionId: string): void {
    const updated = this.sessions().find(s => s.id === sessionId);
    if (updated) {
      this.currentSession.set(updated);
    }
  }

  // Link modal methods
  async onSaveLink(sessionId: string) {
    this.showEditLinkModal.set(false);
    this.editingLinkId.set('');
    this.showLinkModal.set(true);
    this.linkTitle.set('');
    this.linkPath.set('');
    this.linkNotes.set('');
    this.selectedCollectionItemId.set('');
  }

  openLink(path: string): void {
    if (!path) {
      return;
    }

    if (/^https?:\/\//i.test(path)) {
      window.open(path, '_blank', 'noopener,noreferrer');
      return;
    }

    const normalized = path.startsWith('/') ? path : `/${path}`;
    const parts = normalized.replace(/^\//, '').split('/').filter(Boolean);

    if (parts.length > 0 && parts[0] !== 'compendium') {
      this.router.navigate(['/compendium', ...parts]);
      return;
    }

    this.router.navigate([normalized]);
  }

  editLink(linkId: string): void {
    const session = this.currentSession();
    if (!session) {
      return;
    }

    const existing = session.links.find(link => link.id === linkId);
    if (!existing) {
      return;
    }

    this.showLinkModal.set(false);
    this.showEditLinkModal.set(true);
    this.editingLinkId.set(linkId);
    this.selectedCollectionItemId.set('');
    this.linkTitle.set(existing.title ?? '');
    this.linkPath.set(existing.path ?? '');
    this.linkNotes.set(existing.notes ?? '');
  }

  selectCollectionItem(itemId: string) {
    this.selectedCollectionItemId.set(itemId);

    if (!itemId) {
      return;
    }

    const selected = this.savedCollectionItems().find(item => item.id === itemId);
    if (!selected) {
      return;
    }

    this.linkTitle.set(selected.title ?? '');
    this.linkPath.set(selected.path ?? '');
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

      if (this.showEditLinkModal()) {
        const linkId = this.editingLinkId();
        if (!linkId) {
          throw new Error('No link selected for editing');
        }

        await this.sessionPlannerService.updateLink(session.id, linkId, { title, path, notes });
      } else {
        await this.sessionPlannerService.addLink(session.id, title, path, notes);
      }
      
      // Update current session with new link
      this.refreshCurrentSession(session.id);
      
      this.showLinkModal.set(false);
      this.showEditLinkModal.set(false);
      this.editingLinkId.set('');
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
    this.showEditLinkModal.set(false);
    this.editingLinkId.set('');
    this.linkTitle.set('');
    this.linkPath.set('');
    this.linkNotes.set('');
    this.selectedCollectionItemId.set('');
  }

  async editEncounter(encounterId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    const encounter = session.encounters.find(item => item.id === encounterId);
    if (!encounter) return;

    this.editingEncounterId.set(encounterId);
    this.encounterName.set(encounter.name ?? '');
    this.encounterNotes.set(encounter.notes ?? '');
    this.showEncounterModal.set(true);
  }

  // Encounter modal methods
  async onAddEncounter(sessionId: string) {
    this.editingEncounterId.set('');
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
      
      if (this.editingEncounterId()) {
        await this.sessionPlannerService.updateEncounter(session.id, this.editingEncounterId(), { name, notes });
      } else {
        await this.sessionPlannerService.addEncounter(session.id, name, notes);
      }
      
      // Update current session with new encounter
      this.refreshCurrentSession(session.id);
      
      this.showEncounterModal.set(false);
      this.editingEncounterId.set('');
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
    this.editingEncounterId.set('');
    this.encounterName.set('');
    this.encounterNotes.set('');
  }

  async onAddNote(itemId: string) {
    // TODO: Add note to item
    console.log('Add note:', itemId);
  }

  // Initiative Tracker methods
  async onInitiativeTracker(sessionId: string) {
    this.editingCombatantId.set('');
    this.showInitiativeModal.set(true);
    this.resetInitiativeForm();
  }

  async editCombatant(combatantId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    const combatant = this.getInitiativeOrder().find(item => item.id === combatantId);
    if (!combatant) return;

    this.editingCombatantId.set(combatantId);
    this.combatantName.set(combatant.name ?? '');
    this.combatantInitiative.set(String(combatant.initiativeRoll ?? ''));
    this.combatantAC.set(combatant.armorClass != null ? String(combatant.armorClass) : '');
    this.combatantHP.set(combatant.hitPoints != null ? String(combatant.hitPoints) : '');
    this.combatantNotes.set(combatant.notes ?? '');
    this.combatantIsPlayer.set(!!combatant.isPlayer);
    this.showInitiativeModal.set(true);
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
        id: this.editingCombatantId() || 'combatant-' + Date.now(),
        name,
        initiativeRoll: initiative,
        armorClass: this.combatantAC() ? parseInt(this.combatantAC()) : undefined,
        hitPoints: this.combatantHP() ? parseInt(this.combatantHP()) : undefined,
        notes: this.combatantNotes() || undefined,
        isPlayer: this.combatantIsPlayer()
      };
      
      if (this.editingCombatantId()) {
        await this.sessionPlannerService.updateInitiativeCombatant(session.id, this.editingCombatantId(), combatant);
      } else {
        await this.sessionPlannerService.addInitiativeCombatant(session.id, combatant);
      }
      
      // Reload session
      this.refreshCurrentSession(session.id);
      
      this.resetInitiativeForm();
      this.showInitiativeModal.set(false);
      this.editingCombatantId.set('');
    } catch (err) {
      console.error('Failed to add combatant', err);
    } finally {
      this.addingCombatant.set(false);
    }
  }

  cancelAddCombatant() {
    this.showInitiativeModal.set(false);
    this.editingCombatantId.set('');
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
      this.refreshCurrentSession(session.id);
    } catch (err) {
      console.error('Failed to remove combatant', err);
    }
  }

  async editNPC(npcId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    const npc = session.npcs.find(item => item.id === npcId);
    if (!npc) return;

    this.editingNPCId.set(npcId);
    this.npcName.set(npc.name ?? '');
    this.npcDescription.set(npc.description ?? '');
    this.npcNotes.set(npc.notes ?? '');
    this.showNPCModal.set(true);
  }

  async deleteLink(linkId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    try {
      await this.sessionPlannerService.deleteLink(session.id, linkId);
      this.refreshCurrentSession(session.id);
    } catch (err) {
      console.error('Failed to delete link', err);
    }
  }

  async deleteEncounter(encounterId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    try {
      await this.sessionPlannerService.deleteEncounter(session.id, encounterId);
      this.refreshCurrentSession(session.id);
    } catch (err) {
      console.error('Failed to delete encounter', err);
    }
  }

  async deleteNPC(npcId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    try {
      await this.sessionPlannerService.deleteNPC(session.id, npcId);
      this.refreshCurrentSession(session.id);
    } catch (err) {
      console.error('Failed to delete NPC', err);
    }
  }

  async deleteQuest(questId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    try {
      await this.sessionPlannerService.deleteQuest(session.id, questId);
      this.refreshCurrentSession(session.id);
    } catch (err) {
      console.error('Failed to delete quest', err);
    }
  }

  async deleteChecklistItem(itemId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    try {
      await this.sessionPlannerService.deleteChecklistItem(session.id, itemId);
      this.refreshCurrentSession(session.id);
    } catch (err) {
      console.error('Failed to delete checklist item', err);
    }
  }

  // NPC List methods
  async onAddNPC(sessionId: string) {
    this.editingNPCId.set('');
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
      
      if (this.editingNPCId()) {
        await this.sessionPlannerService.updateNPC(session.id, this.editingNPCId(), {
          name,
          description: this.npcDescription(),
          notes: this.npcNotes()
        });
      } else {
        await this.sessionPlannerService.addNPC(session.id, name, this.npcDescription(), this.npcNotes());
      }
      
      // Reload session
      this.refreshCurrentSession(session.id);
      
      this.showNPCModal.set(false);
      this.editingNPCId.set('');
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
    this.editingNPCId.set('');
    this.npcName.set('');
    this.npcDescription.set('');
    this.npcNotes.set('');
  }

  async editQuest(questId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    const quest = session.quests.find(item => item.id === questId);
    if (!quest) return;

    this.editingQuestId.set(questId);
    this.questTitle.set(quest.title ?? '');
    this.questDescription.set(quest.description ?? '');
    this.showQuestModal.set(true);
  }

  // Quest List methods
  async onAddQuest(sessionId: string) {
    this.editingQuestId.set('');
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
      
      if (this.editingQuestId()) {
        await this.sessionPlannerService.updateQuest(session.id, this.editingQuestId(), {
          title,
          description: this.questDescription()
        });
      } else {
        await this.sessionPlannerService.addQuest(session.id, title, this.questDescription());
      }
      
      // Reload session
      this.refreshCurrentSession(session.id);
      
      this.showQuestModal.set(false);
      this.editingQuestId.set('');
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
    this.editingQuestId.set('');
    this.questTitle.set('');
    this.questDescription.set('');
  }

  async editChecklistItem(itemId: string): Promise<void> {
    const session = this.currentSession();
    if (!session) return;

    const item = session.checklist.find(entry => entry.id === itemId);
    if (!item) return;

    this.editingChecklistItemId.set(itemId);
    this.checklistText.set(item.text ?? '');
    this.showChecklistModal.set(true);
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
    this.editingChecklistItemId.set('');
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
      
      if (this.editingChecklistItemId()) {
        await this.sessionPlannerService.updateChecklistItem(session.id, this.editingChecklistItemId(), { text });
      } else {
        await this.sessionPlannerService.addChecklistItem(session.id, text);
      }
      
      // Reload session
      this.refreshCurrentSession(session.id);
      
      this.editingChecklistItemId.set('');
      this.checklistText.set('');
    } catch (err) {
      console.error('Failed to add checklist item', err);
    } finally {
      this.addingChecklistItem.set(false);
    }
  }

  cancelAddChecklistItem() {
    this.showChecklistModal.set(false);
    this.editingChecklistItemId.set('');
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
